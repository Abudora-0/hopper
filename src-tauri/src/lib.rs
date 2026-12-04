mod actions;
mod commands;
mod hop;
mod platform;
mod scheduler;
mod settings;
mod store;
mod tray;

use tauri::{Manager, RunEvent};
use tauri_plugin_autostart::MacosLauncher;

/// Passed by the autostart entry so Hopper boots into the tray only.
const HIDDEN_FLAG: &str = "--hidden";

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Must be first: a second launch just focuses the running Hopper.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| tray::show_main(app, None)))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_positioner::init())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![HIDDEN_FLAG])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| settings::on_shortcut(app, shortcut, event.state()))
                .build(),
        )
        .manage(settings::Applied::default())
        .manage(tray::SwitcherBlur::default())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            app.manage(store::Store::open(dir));
            let handle = app.handle();
            tray::create(handle)?;
            settings::apply(handle);
            scheduler::start(handle);
            tray::refresh_tooltip(handle);
            if !std::env::args().any(|a| a == HIDDEN_FLAG) {
                tray::show_main(handle, None);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_data,
            commands::save_data,
            commands::detect_browsers,
            commands::open_account,
            commands::show_main,
            commands::quit_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Hopper")
        .run(|_app, event| {
            // Closing the last window keeps Hopper in the tray; only Quit exits.
            if let RunEvent::ExitRequested { api, code: None, .. } = event {
                api.prevent_exit();
            }
        });
}
