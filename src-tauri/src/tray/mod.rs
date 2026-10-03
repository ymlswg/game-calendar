use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    App, Emitter, Manager,
};

pub fn create_tray(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let show_hide = MenuItem::with_id(app, "show_hide", "显示/隐藏挂件", true, None::<&str>)?;
    let lock = MenuItem::with_id(app, "lock", "锁定/解锁窗口", true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", "打开设置", true, None::<&str>)?;
    let autostart = MenuItem::with_id(app, "autostart", "开机自启动", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出程序", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_hide, &lock, &settings, &autostart, &quit])?;

    let builder = TrayIconBuilder::new()
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| {
            let Some(window) = app.get_webview_window("main") else {
                return;
            };

            match event.id.as_ref() {
                "show_hide" => {
                    let hide = window.is_visible().unwrap_or(true);
                    for (_, panel) in app.webview_windows() {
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
