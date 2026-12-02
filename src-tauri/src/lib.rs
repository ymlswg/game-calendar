mod db;
mod tray;
mod window;
mod official;
mod game_activity;
mod updater;

use tauri::Manager;

#[tauri::command]
fn startup_diagnostic(message: String) {
    if std::env::var_os("CALENDAR_DIAGNOSTICS").is_some() { eprintln!("frontend: {message}"); }
}

pub fn data_directory(_app: &tauri::AppHandle) -> Result<std::path::PathBuf, tauri::Error> {
    if let Some(path) = std::env::var_os("CALENDAR_DATA_DIR") {
        return Ok(std::path::PathBuf::from(path));
    }
    Ok(std::env::current_exe()?.parent().ok_or_else(|| std::io::Error::other("无法确定程序目录"))?.join("data"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut context = tauri::generate_context!();
    // Build explicitly so the absolute, portable WebView directory is respected.
    for window in &mut context.config_mut().app.windows { window.create = false; }
    let result = tauri::Builder::default()
        .manage(window::PanelRegions::default())
        .manage(window::WindowLock::default())
        .manage(game_activity::ActivityMonitor::default())
        .manage(updater::Updater::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .on_window_event(|window, event| {
            if matches!(window.label(), "main" | "sidebar") && matches!(event, tauri::WindowEvent::Resized(_)) {
                let _ = crate::window::apply_native_window_shape(window);
            }
        })
        .invoke_handler(tauri::generate_handler![
            startup_diagnostic,
            updater::check_app_update,
            updater::install_app_update,
            db::list_events,
            db::upsert_event,
            db::delete_event,
            db::list_sticky_notes,
            db::upsert_sticky_note,
            db::delete_sticky_note,
            db::get_settings,
            db::set_setting,
            db::export_backup,
            db::import_backup_json,
            db::library::list_library_items,
            db::library::upsert_library_item,
            window::load_window_state,
            window::remember_calendar_height,
            window::reset_calendar_width,
            window::set_window_locked,
            window::open_settings_panel
            ,window::open_library
            ,window::set_panel_regions
            ,window::request_main
            ,official::fetch_official_news
            ,game_activity::get_game_activity
            ,game_activity::launch_game_target
        ])
        .setup(|app| {
            let data = data_directory(app.handle())?;
            std::fs::create_dir_all(&data)?;
            // WebView IPC can arrive while the second window is being built.
            // All command state must exist before creating either WebView.
            app.manage(db::Database::initialize(app.handle())?);
            window::initialize_lock(app.handle()).map_err(std::io::Error::other)?;
            let config = app.config().app.windows[0].clone();
            tauri::WebviewWindowBuilder::from_config(app, &config)?
                .disable_drag_drop_handler()
                .inner_size(window::DEFAULT_CALENDAR_WIDTH_DIP, 640.0).min_inner_size(420.0, 320.0).max_inner_size(1400.0, 1600.0)
                .minimizable(false).maximizable(false)
                .data_directory(data.join("webview"))
                .build()?;
            tauri::WebviewWindowBuilder::new(app, "sidebar", tauri::WebviewUrl::App("index.html?panel=sidebar".into()))
                .title("Calendar Events").inner_size(320.0, 640.0).min_inner_size(300.0, 320.0).max_inner_size(1400.0, 1600.0)
                .decorations(false).transparent(true).shadow(false).skip_taskbar(true)
                .minimizable(false).maximizable(false).resizable(true)
                .data_directory(data.join("webview")).build()?;
            game_activity::start(app.handle().clone());
            window::apply_saved_window_state(app)?;
            tray::create_tray(app)?;
            Ok(())
        })
        .run(context);
    if let Err(error) = result {
        #[cfg(windows)]
        unsafe {
            use windows::{core::{w, PCWSTR}, Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_OK, MB_ICONERROR}};
            let message: Vec<u16> = format!("日历启动失败：{error}\n\n请完整解压到可写文件夹。若缺少 WebView2，请按使用说明安装微软官方运行库。")
                .encode_utf16().chain(Some(0)).collect();
            MessageBoxW(None, PCWSTR(message.as_ptr()), w!("日历启动失败"), MB_OK | MB_ICONERROR);
        }
        eprintln!("{error}");
    }
}
