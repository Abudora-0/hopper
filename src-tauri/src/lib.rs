mod actions;
mod briefs;
mod commands;
mod hop;
mod limits;
mod platform;
mod scheduler;
mod server;
mod settings;
mod spaces;
mod store;
mod tray;
mod updates;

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
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![HIDDEN_FLAG])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| settings::on_shortcut(app, shortcut, event.state()))
                .build(),
        )
        .manage(settings::Applied::default())
        .manage(tray::SwitcherBlur::default())
        .manage(updates::Pending::default())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            let handle = app.handle();
            app.manage(server::BrowserView::new(handle, dir.clone()));
            app.manage(briefs::Briefs::new(&dir));
            app.manage(limits::Bridge::new(&dir));
            let after_update = updates::take_restart_note(&dir);
            app.manage(store::Store::open(dir));
            let local = app.path().app_local_data_dir()?;
            let spaces = spaces::Spaces::new(local.join("spaces"), local.join("spaces-folder.txt"));
            spaces.sweep();
            app.manage(spaces);
            tray::create(handle)?;
            settings::apply(handle);
            scheduler::start(handle);
            limits::start(handle);
            tray::refresh_tooltip(handle);
            updates::watch(handle);
            if !after_update.unwrap_or_else(|| std::env::args().any(|a| a == HIDDEN_FLAG)) {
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
            commands::shortcut_errors,
            commands::browser_view_status,
            commands::open_browser_view,
            commands::reset_browser_view_link,
            commands::read_brief,
            commands::write_brief,
            commands::delete_brief,
            commands::show_briefs_folder,
            commands::check_update,
            commands::install_update,
            commands::open_link,
            commands::spaces_info,
            commands::clean_spaces,
            commands::move_spaces,
            commands::show_spaces_folder,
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
