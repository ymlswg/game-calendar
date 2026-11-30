use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf};
use tauri::{App, AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Window};

#[cfg(windows)]
mod glass;
#[cfg(windows)]
mod desktop;

#[derive(Default)]
pub struct PanelRegions(std::sync::Mutex<std::collections::HashMap<String, Vec<PanelRect>>>);
#[derive(Default)]
pub struct WindowLock(std::sync::atomic::AtomicBool);

#[derive(Clone, Deserialize)]
pub struct PanelRect {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

#[tauri::command]
pub fn set_panel_regions(window: Window, rects: Vec<PanelRect>) -> Result<(), String> {
    if rects.len() > 2
        || rects.iter().any(|r| {
            ![r.x, r.y, r.width, r.height].iter().all(|v| v.is_finite())
                || r.width <= 0.0
                || r.height <= 0.0
        })
    {
        return Err("无效的面板区域".into());
    }
    window
        .state::<PanelRegions>()
        .0
        .lock()
        .map_err(|e| e.to_string())?.insert(window.label().into(), rects);
    // Region APIs and the subclass are used only on this widget's own HWND.
    let cloned = window.clone();
    window
        .run_on_main_thread(move || {
            if let Err(error) = apply_native_window_shape(&cloned) {
                eprintln!("无法更新日历面板区域: {error}");
            }
        })
        .map_err(|e| e.to_string())
}

const CURRENT_PLACEMENT_VERSION: u32 = 4;
const DEFAULT_WIDTH: u32 = 500;
const DEFAULT_HEIGHT: u32 = 640;
const MIN_STORED_WIDTH: u32 = 420;
const MAX_STORED_WIDTH: u32 = 1400;
const EDGE_MARGIN: i32 = 18;
const TASKBAR_CLEARANCE: i32 = 64;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowState {
    pub locked: bool,
    pub x: Option<i32>,
    pub y: Option<i32>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    #[serde(default, rename = "placementVersion")]
    pub placement_version: u32,
}

impl Default for WindowState {
    fn default() -> Self {
        Self {
            locked: false,
            x: None,
            y: None,
            width: None,
            height: None,
            placement_version: 0,
        }
    }
}

#[tauri::command]
pub fn load_window_state(window: Window) -> Result<Option<WindowState>, String> {
    let mut state = read_window_state(window.app_handle(), window.label())?.unwrap_or_default();
    state.locked = window.state::<WindowLock>().0.load(std::sync::atomic::Ordering::Relaxed);
    Ok(Some(state))
}

pub fn initialize_lock(app: &AppHandle) -> Result<(), String> {
    let locked = read_window_state(app, "main")?.unwrap_or_default().locked;
    app.state::<WindowLock>().0.store(locked, std::sync::atomic::Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
pub fn save_window_state(window: Window, mut state: WindowState) -> Result<(), String> {
    state.locked = window.state::<WindowLock>().0.load(std::sync::atomic::Ordering::Relaxed);
    let mut state = sanitize_window_state(state);
    if window.label() == "sidebar" { state.width = state.width.map(|width| width.max(300)); }
    write_window_state(window.app_handle(), window.label(), &state)
}

#[tauri::command]
pub fn set_window_locked(app: AppHandle, locked: bool) -> Result<(), String> {
    app.state::<WindowLock>().0.store(locked, std::sync::atomic::Ordering::Relaxed);
    for (label, window) in app.webview_windows() {
        if label != "main" && label != "sidebar" { continue; }
        window.set_resizable(!locked).map_err(|e| e.to_string())?;
        let mut state = read_window_state(&app, &label)?.unwrap_or_default();
        state.locked = locked;
        write_window_state(&app, &label, &state)?;
    }
    app.emit("window-lock-changed", locked).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_library(app: AppHandle, item_id: String) -> Result<(), String> {
    use std::hash::{Hash, Hasher};
    if item_id.is_empty() { return Err("请选择资料".into()); }
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    item_id.hash(&mut hasher);
    let label = format!("library-{:x}", hasher.finish());
    if let Some(window) = app.get_webview_window(&label) {
        window.show().map_err(|e| e.to_string())?;
        window.unminimize().map_err(|e| e.to_string())?;
        return window.set_focus().map_err(|e| e.to_string());
    }
    let data = crate::data_directory(&app).map_err(|e| e.to_string())?;
    // Use URL query encoding for imported IDs as well as UUIDs.
    let mut url = tauri::Url::parse("http://localhost/index.html").map_err(|e| e.to_string())?;
    url.query_pairs_mut().append_pair("panel", "library").append_pair("item", &item_id);
    let path = format!("index.html?{}", url.query().unwrap_or_default());
    let window = tauri::WebviewWindowBuilder::new(&app, label, tauri::WebviewUrl::App(path.into()))
        .title("资料夹").inner_size(1100.0, 780.0).min_inner_size(600.0, 420.0)
        .center().decorations(false).resizable(true).maximizable(true)
        .disable_drag_drop_handler().data_directory(data.join("webview"))
        .build().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn request_main(app: AppHandle, request: serde_json::Value) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.show().map_err(|e| e.to_string())?;
        window.set_focus().map_err(|e| e.to_string())?;
        window.emit("editor-requested", request).map_err(|e| e.to_string())?;
    }
    Ok(())
}

// Invoked on the UI thread by the tray. Temporary: restart returns to desktop mode.
pub fn set_foreground(app: &AppHandle, enabled: bool) -> Result<(), String> {
    // Change both flags first: Windows can reorder sibling popups with the same
    // desktop owner while clearing the second window's TOPMOST flag.
    for label in ["main", "sidebar"] {
        let panel = app.get_webview_window(label).ok_or("日历窗口不存在")?;
        panel.set_always_on_top(enabled).map_err(|error| error.to_string())?;
        if enabled {
            panel.show().map_err(|error| error.to_string())?;
            panel.unminimize().map_err(|error| error.to_string())?;
        }
    }
    if !enabled {
        for label in ["main", "sidebar"] {
            let panel = app.get_webview_window(label).ok_or("日历窗口不存在")?;
            #[cfg(windows)]
            desktop::return_to_desktop(panel.hwnd().map_err(|error| error.to_string())?)?;
        }
    }
    if enabled {
        if let Some(main) = app.get_webview_window("main") { main.set_focus().map_err(|error| error.to_string())?; }
    }
    Ok(())
}

#[tauri::command]
pub fn open_settings_panel(window: Window) -> Result<(), String> {
    window
        .emit("settings-requested", ())
        .map_err(|error| error.to_string())
}

pub fn apply_saved_window_state(app: &App) -> Result<(), Box<dyn std::error::Error>> {
    let main_state = read_window_state(app.handle(), "main")?.unwrap_or_default();
    let locked = main_state.locked;
    app.state::<WindowLock>().0.store(locked, std::sync::atomic::Ordering::Relaxed);
    for label in ["main", "sidebar"] {
    let Some(window) = app.get_webview_window(label) else { continue };
    let mut state = read_window_state(app.handle(), label)?.unwrap_or_default();
    let needs_widget_placement = state.placement_version < CURRENT_PLACEMENT_VERSION;

    if needs_widget_placement {
        state.locked = locked;
        state.width = Some(if label == "sidebar" { 320 } else { DEFAULT_WIDTH });
        state.height = Some(DEFAULT_HEIGHT);
        state.placement_version = CURRENT_PLACEMENT_VERSION;
    }

    let stored_width = state.width.unwrap_or(DEFAULT_WIDTH);
    let min_width = if label == "sidebar" { 300 } else { MIN_STORED_WIDTH };
    let width = stored_width.clamp(min_width, MAX_STORED_WIDTH);
    let width_was_sanitized = width != stored_width;
    let height = state.height.unwrap_or(DEFAULT_HEIGHT).clamp(320, 1600);
    state.width = Some(width);
    window.set_size(PhysicalSize::new(width, height))?;

    if needs_widget_placement || width_was_sanitized {
        let mut position = bottom_right_position(&window, width, height)?;
        if label == "main" { position.x -= 332; }
        window.set_position(position)?;
        state.x = Some(position.x);
        state.y = Some(position.y);
        write_window_state(&app.handle(), label, &state)?;
    } else if let (Some(x), Some(y)) = (state.x, state.y) {
        window.set_position(PhysicalPosition::new(x, y))?;
    }

    // Keep restored windows reachable after monitor changes.
    if let Some(monitor) = window.current_monitor()?.or(window.primary_monitor()?) {
        let work = monitor.work_area();
        let size = window.outer_size()?;
        let size = PhysicalSize::new(size.width.min(work.size.width), size.height.min(work.size.height));
        window.set_size(size)?;
        let position = window.outer_position()?;
        window.set_position(PhysicalPosition::new(position.x.clamp(work.position.x, work.position.x + (work.size.width - size.width) as i32), position.y.clamp(work.position.y, work.position.y + (work.size.height - size.height) as i32)))?;
    }
    window.set_resizable(!locked)?;
    #[cfg(windows)]
    install_frameless_handler(window.hwnd()?).map_err(std::io::Error::other)?;
    #[cfg(windows)]
    {
        desktop::install(window.hwnd()?).map_err(std::io::Error::other)?;
        // Older Windows versions may not support the compositor backdrop.
        // Keep the usable translucent CSS panels instead of aborting startup.
        if let Err(error) = glass::initialize(window.hwnd()?) {
            eprintln!("桌面磨砂不可用，使用透明面板: {error}");
        }
    }
    apply_webview_window_shape(&window).map_err(std::io::Error::other)?;
    }

    Ok(())
}

#[cfg(windows)]
pub fn apply_native_window_shape(window: &tauri::Window) -> Result<(), String> {
    let size = window.outer_size().map_err(|error| error.to_string())?;
    let scale_factor = window.scale_factor().map_err(|error| error.to_string())?;
    let rects = window
        .state::<PanelRegions>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .get(window.label()).cloned().unwrap_or_default();
    set_native_window_shape(
        window.hwnd().map_err(|error| error.to_string())?,
        size,
        scale_factor,
        &rects,
    )
}

#[cfg(windows)]
fn apply_webview_window_shape(window: &tauri::WebviewWindow) -> Result<(), String> {
    let size = window.outer_size().map_err(|error| error.to_string())?;
    let scale_factor = window.scale_factor().map_err(|error| error.to_string())?;
    let rects = window
        .state::<PanelRegions>()
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .get(window.label()).cloned().unwrap_or_default();
    set_native_window_shape(
        window.hwnd().map_err(|error| error.to_string())?,
        size,
        scale_factor,
        &rects,
    )
}

#[cfg(windows)]
fn set_native_window_shape(
    hwnd: windows::Win32::Foundation::HWND,
    size: PhysicalSize<u32>,
    scale_factor: f64,
    rects: &[PanelRect],
) -> Result<(), String> {
    // Let Composition/WebView alpha coverage draw the edge. GDI window regions
    // quantize it to hard integer pixels and cut off the anti-aliased fringe.
    glass::update(hwnd, size, scale_factor, rects).map_err(|error| error.to_string())
}

#[cfg(windows)]
fn install_frameless_handler(hwnd: windows::Win32::Foundation::HWND) -> Result<(), String> {
    use windows::Win32::UI::{Shell::SetWindowSubclass, WindowsAndMessaging::*};
    unsafe {
        // Clear the hard region once; Composition draws the smooth edge.
        let _ = windows::Win32::Graphics::Gdi::SetWindowRgn(hwnd, None, true);
        if !SetWindowSubclass(hwnd, Some(frameless_proc), 0xCA1, 0).as_bool() {
            return Err("无法安装窗口边框处理器".into());
        }
        SetWindowPos(
            hwnd,
            None,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(windows)]
unsafe extern "system" fn frameless_proc(
    hwnd: windows::Win32::Foundation::HWND,
    msg: u32,
    wparam: windows::Win32::Foundation::WPARAM,
    lparam: windows::Win32::Foundation::LPARAM,
    id: usize,
    _data: usize,
) -> windows::Win32::Foundation::LRESULT {
    use windows::Win32::{
        Foundation::LRESULT,
        UI::{
            Shell::{DefSubclassProc, RemoveWindowSubclass},
            WindowsAndMessaging::*,
        },
    };
    match msg {
        WM_NCCALCSIZE if wparam.0 != 0 => LRESULT(0),
        WM_NCPAINT => LRESULT(0),
        WM_NCACTIVATE => LRESULT(1),
        WM_NCDESTROY => {
            let _ = RemoveWindowSubclass(hwnd, Some(frameless_proc), id);
            DefSubclassProc(hwnd, msg, wparam, lparam)
        }
        _ => DefSubclassProc(hwnd, msg, wparam, lparam),
    }
}

#[cfg(not(windows))]
pub fn apply_native_window_shape(_window: &tauri::Window) -> Result<(), String> {
    Ok(())
}

#[cfg(not(windows))]
fn apply_webview_window_shape(_window: &tauri::WebviewWindow) -> Result<(), String> {
    Ok(())
}

fn bottom_right_position(
    window: &tauri::WebviewWindow,
    width: u32,
    height: u32,
) -> Result<PhysicalPosition<i32>, Box<dyn std::error::Error>> {
    let monitor = window
        .current_monitor()?
        .or(window.primary_monitor()?)
        .ok_or("No monitor is available")?;
    let origin = monitor.position();
    let size = monitor.size();
    let x = origin.x + size.width as i32 - width as i32 - EDGE_MARGIN;
    let y = origin.y + size.height as i32 - height as i32 - TASKBAR_CLEARANCE;

    Ok(PhysicalPosition::new(
        x.max(origin.x + EDGE_MARGIN),
        y.max(origin.y + EDGE_MARGIN),
    ))
}

fn state_file(app: &AppHandle, label: &str) -> Result<PathBuf, String> {
    let dir = crate::data_directory(app).map_err(|error| error.to_string())?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir.join(if label == "sidebar" { "window-sidebar.json" } else { "window-state.json" }))
}

fn read_window_state(app: &AppHandle, label: &str) -> Result<Option<WindowState>, String> {
    let path = state_file(app, label)?;

    if !path.exists() {
        return Ok(None);
    }

    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    let state = serde_json::from_str(&raw).map_err(|error| error.to_string())?;
    Ok(Some(state))
}

fn sanitize_window_state(mut state: WindowState) -> WindowState {
    state.width = state
        .width
        .map(|width| width.clamp(300, MAX_STORED_WIDTH));
    state.height = state.height.map(|height| height.clamp(320, 1600));
    state
}

fn write_window_state(app: &AppHandle, label: &str, state: &WindowState) -> Result<(), String> {
    let path = state_file(app, label)?;
    let raw = serde_json::to_string_pretty(state).map_err(|error| error.to_string())?;
    fs::write(path, raw).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stored_window_width_is_clamped_before_persisting() {
        let state = WindowState {
            locked: false,
            x: Some(48),
            y: Some(148),
            width: Some(3856),
            height: Some(810),
            placement_version: CURRENT_PLACEMENT_VERSION,
        };

        let sanitized = sanitize_window_state(state);

        assert_eq!(sanitized.width, Some(MAX_STORED_WIDTH));
        assert_eq!(sanitized.height, Some(810));
    }
}
