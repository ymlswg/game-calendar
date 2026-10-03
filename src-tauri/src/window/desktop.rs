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

fn desktop_style(style: u32) -> u32 {
    (style | WS_POPUP.0) & !(WS_CHILD.0 | WS_MINIMIZEBOX.0 | WS_MAXIMIZEBOX.0)
}

unsafe fn attach(hwnd: HWND) {
    let desktop = GetShellWindow();
    if !desktop.0.is_null() && GetWindowLongPtrW(hwnd, GWLP_HWNDPARENT) != desktop.0 as isize {
        // An owner preserves top-level coordinates, WebView focus and native dragging.
        // Owned popups stay above their owner when Show Desktop raises the shell.
        SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, desktop.0 as isize);
        let _ = SetWindowPos(hwnd, Some(HWND_BOTTOM), 0, 0, 0, 0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
    }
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
        WM_TIMER if wp.0 == TIMER => { attach(hwnd); LRESULT(0) }
        WM_SYSCOMMAND if wp.0 as u32 & 0xfff0 == SC_MINIMIZE => LRESULT(0),
        WM_ACTIVATE if wp.0 & 0xffff == WA_INACTIVE as usize => {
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
}
