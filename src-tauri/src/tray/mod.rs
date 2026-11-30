use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    App, Emitter, Manager,
};

pub fn create_tray(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let show_hide = MenuItem::with_id(app, "show_hide", "显示/隐藏挂件", true, None::<&str>)?;
    let foreground = MenuItem::with_id(app, "foreground", "将日历置于最前", true, None::<&str>)?;
    let lock = MenuItem::with_id(app, "lock", "锁定/解锁窗口", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "打开设置", true, None::<&str>)?;
    let autostart = MenuItem::with_id(app, "autostart", "开机自启动", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出程序", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_hide, &foreground, &lock, &settings, &autostart, &quit])?;

    let builder = TrayIconBuilder::new()
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(move |app, event| {
            let Some(window) = app.get_webview_window("main") else {
                return;
            };

            match event.id.as_ref() {
                "foreground" => {
                    let handle = app.clone();
                    let item = foreground.clone();
                    let _ = app.run_on_main_thread(move || {
                        let result = (|| -> Result<(), String> {
                            let main = handle.get_webview_window("main").ok_or("日历窗口不存在")?;
                            let previous = main.is_always_on_top().map_err(|error| error.to_string())?;
                            if let Err(error) = crate::window::set_foreground(&handle, !previous) {
                                let _ = crate::window::set_foreground(&handle, previous);
                                return Err(error);
                            }
                            item.set_text(if previous { "将日历置于最前" } else { "返回桌面层级" }).map_err(|error| error.to_string())
                        })();
                        if let Err(error) = result { let _ = handle.emit("window-action-error", error); }
                    });
                }
                "show_hide" => {
                    let hide = window.is_visible().unwrap_or(true);
                    for (label, panel) in app.webview_windows() {
                        if label != "main" && label != "sidebar" { continue; }
                        if hide { let _ = panel.hide(); } else { let _ = panel.show(); }
                    }
                }
                "lock" => {
                    let _ = window.emit("toggle-lock-requested", ());
                }
                "settings" => {
                    let _ = window.show();
                    let _ = window.set_focus();
                    let _ = window.emit("settings-requested", ());
                }
                "autostart" => {
                    let _ = window.emit("autostart-requested", ());
                }
                "quit" => {
                    app.exit(0);
                }
                _ => {}
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder.icon(icon.clone()).build(app)?;
    } else {
        builder.build(app)?;
    }

    Ok(())
}
