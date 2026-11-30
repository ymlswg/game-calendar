//! A non-minimizable popup owned by the desktop, not a topmost app window.
//! Only our own HWND is modified; Explorer is neither patched nor subclassed.
use windows::{
    Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_EXCLUDED_FROM_PEEK},
        UI::{Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass}, WindowsAndMessaging::*},
    },
};

const SUBCLASS: usize = 0xCA2;
const TIMER: usize = 0xCA2;
const RETURN_TO_DESKTOP: u32 = WM_APP + 0xCA2;

fn desktop_style(style: u32) -> u32 {
    (style | WS_POPUP.0) & !(WS_CHILD.0 | WS_MINIMIZEBOX.0 | WS_MAXIMIZEBOX.0)
}

unsafe fn attach(hwnd: HWND) {
    // Temporary foreground mode must survive focus changes and this recovery timer.
    if is_foreground(hwnd) { return; }
    let desktop = GetShellWindow();
    if !desktop.0.is_null() && GetWindowLongPtrW(hwnd, GWLP_HWNDPARENT) != desktop.0 as isize {
        // An owner preserves top-level coordinates, WebView focus and native dragging.
        // Owned popups stay above their owner when Show Desktop raises the shell.
        SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, desktop.0 as isize);
        let _ = SetWindowPos(hwnd, Some(HWND_BOTTOM), 0, 0, 0, 0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
    }
}

unsafe fn is_foreground(hwnd: HWND) -> bool {
    GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0
}

pub fn return_to_desktop(hwnd: HWND) -> Result<(), String> {
    unsafe {
        lower_to_desktop(hwnd)?;
        // Tray menu teardown may restore the previously active main window.
        // Reassert once after that message finishes, not on a continuous timer.
        PostMessageW(Some(hwnd), RETURN_TO_DESKTOP, WPARAM(0), LPARAM(0))
            .map_err(|error| error.to_string())
    }
}

unsafe fn lower_to_desktop(hwnd: HWND) -> Result<(), String> {
    if is_foreground(hwnd) { return Ok(()); }
    attach(hwnd);
    SetWindowPos(hwnd, Some(HWND_BOTTOM), 0, 0, 0, 0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER)
        .map_err(|error| error.to_string())
}

pub fn install(hwnd: HWND) -> Result<(), String> {
    unsafe {
        if !SetWindowSubclass(hwnd, Some(window_proc), SUBCLASS, 0).as_bool() {
            return Err("无法启用桌面窗口层级".into());
        }
        SetWindowLongPtrW(hwnd, GWL_STYLE, desktop_style(GetWindowLongPtrW(hwnd, GWL_STYLE) as u32) as isize);
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ((ex | WS_EX_TOOLWINDOW.0) & !WS_EX_APPWINDOW.0) as isize);
        let enabled: i32 = 1;
        let _ = DwmSetWindowAttribute(hwnd, DWMWA_EXCLUDED_FROM_PEEK, &enabled as *const _ as _, 4);
        attach(hwnd);
        SetWindowPos(hwnd, Some(HWND_BOTTOM), 0, 0, 0, 0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_FRAMECHANGED)
            .map_err(|e| e.to_string())?;
        // Reattach if Explorer was absent at login or restarted. No process polling.
        if SetTimer(Some(hwnd), TIMER, 2000, None) == 0 {
            return Err("无法启用桌面层级恢复".into());
        }
    }
    Ok(())
}

unsafe extern "system" fn window_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM, id: usize, _: usize) -> LRESULT {
    match msg {
        RETURN_TO_DESKTOP => { let _ = lower_to_desktop(hwnd); LRESULT(0) }
        WM_TIMER if wp.0 == TIMER => { attach(hwnd); LRESULT(0) }
        WM_SYSCOMMAND if wp.0 as u32 & 0xfff0 == SC_MINIMIZE => LRESULT(0),
        WM_ACTIVATE if wp.0 & 0xffff == WA_INACTIVE as usize && !is_foreground(hwnd) => {
            let result = DefSubclassProc(hwnd, msg, wp, lp);
            let _ = SetWindowPos(hwnd, Some(HWND_BOTTOM), 0, 0, 0, 0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
            result
        }
        WM_NCDESTROY => {
            let _ = KillTimer(Some(hwnd), TIMER);
            let _ = RemoveWindowSubclass(hwnd, Some(window_proc), id);
            DefSubclassProc(hwnd, msg, wp, lp)
        }
        _ => DefSubclassProc(hwnd, msg, wp, lp),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn desktop_popup_cannot_be_minimized_but_keeps_visibility() {
        let style = desktop_style((WS_OVERLAPPEDWINDOW | WS_VISIBLE | WS_CLIPCHILDREN).0);
        assert_ne!(style & WS_POPUP.0, 0);
        assert_ne!(style & WS_VISIBLE.0, 0);
        assert_ne!(style & WS_CLIPCHILDREN.0, 0);
        assert_eq!(style & (WS_MINIMIZEBOX | WS_MAXIMIZEBOX | WS_CHILD).0, 0);
    }

    #[test]
    fn foreground_survives_focus_and_timer_then_restores_desktop_owner() {
        use windows::core::w;
        unsafe {
            // A private hidden fixture HWND: never change another app's windows.
            let hwnd = CreateWindowExW(WS_EX_TOOLWINDOW, w!("STATIC"), w!("Calendar layer test"),
                WS_POPUP, 0, 0, 100, 100, None, None, None, None).unwrap();
            struct Fixture(HWND);
            impl Drop for Fixture { fn drop(&mut self) { unsafe { let _ = DestroyWindow(self.0); } } }
            let _fixture = Fixture(hwnd);
            install(hwnd).unwrap();
            SetWindowPos(hwnd, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER).unwrap();
            assert!(is_foreground(hwnd));
            SendMessageW(hwnd, WM_ACTIVATE, Some(WPARAM(WA_INACTIVE as usize)), Some(LPARAM(0)));
            SendMessageW(hwnd, WM_TIMER, Some(WPARAM(TIMER)), Some(LPARAM(0)));
            assert!(is_foreground(hwnd));
            SetWindowPos(hwnd, Some(HWND_NOTOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER).unwrap();
            return_to_desktop(hwnd).unwrap();
            assert!(!is_foreground(hwnd));
            assert_eq!(GetWindowLongPtrW(hwnd, GWLP_HWNDPARENT), GetShellWindow().0 as isize);
            // A fast second click must not let an old queued return undo topmost.
            SetWindowPos(hwnd, Some(HWND_TOPMOST), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER).unwrap();
            SendMessageW(hwnd, RETURN_TO_DESKTOP, Some(WPARAM(0)), Some(LPARAM(0)));
            assert!(is_foreground(hwnd));
        }
    }
}
