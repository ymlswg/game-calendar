#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

fn main() {
    // Direct/autostart launches of the workspace build must use the same data as the launcher.
    #[cfg(debug_assertions)]
    {
        let workspace = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
        if std::env::var_os("CALENDAR_DATA_DIR").is_none() {
            std::env::set_var("CALENDAR_DATA_DIR", workspace.join(".runtime/calendar-data"));
        }
        let temp = workspace.join(".runtime/temp");
        let _ = std::fs::create_dir_all(&temp);
        std::env::set_var("TEMP", &temp);
        std::env::set_var("TMP", &temp);
    }
    #[cfg(not(debug_assertions))]
    if let Ok(exe) = std::env::current_exe() {
        if let Some(folder) = exe.parent() {
            let data = std::env::var_os("CALENDAR_DATA_DIR").map(std::path::PathBuf::from).unwrap_or_else(|| folder.join("data"));
            std::env::set_var("CALENDAR_DATA_DIR", &data);
            let temp = data.join("temp");
            let _ = std::fs::create_dir_all(&temp);
            std::env::set_var("TEMP", &temp);
            std::env::set_var("TMP", &temp);
            // An optional official Fixed Version runtime can travel with the folder.
            let runtime = folder.join("WebView2Runtime");
            if runtime.join("msedgewebview2.exe").is_file() {
                std::env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", runtime);
            }
        }
    }
    // An update relaunch can start just before the previous process exits.
    // Hold a per-data-folder lock for the entire application lifetime.
    let instance_lock = std::env::var_os("CALENDAR_DATA_DIR").and_then(|data| {
        std::fs::OpenOptions::new().read(true).write(true).create(true).truncate(false)
            .open(std::path::PathBuf::from(data).join(".instance-lock")).ok()
    });
    if let Some(lock) = &instance_lock {
        let mut acquired = false;
        for _ in 0..50 {
            if lock.try_lock().is_ok() { acquired = true; break; }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        if !acquired { return; }
    }
    desktop_calendar_widget_lib::run();
}
