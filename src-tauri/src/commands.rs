//! Thin handlers the front end calls. Logic lives in TypeScript or in actions.rs.

use serde_json::Value;
use tauri::{AppHandle, Manager, State};

use crate::store::{Snapshot, Store};
use crate::{actions, platform, server, settings, tray};

#[tauri::command]
pub fn get_data(store: State<Store>) -> Snapshot {
    store.snapshot()
}

#[tauri::command]
pub fn save_data(app: AppHandle, store: State<Store>, data: Value, base_revision: u64) -> Result<u64, String> {
    let revision = store.save(data, base_revision)?;
    actions::data_changed(&app, revision);
    Ok(revision)
}

#[tauri::command]
pub async fn detect_browsers() -> Vec<platform::BrowserInfo> {
    platform::detect_browsers()
}

#[tauri::command]
pub fn open_account(app: AppHandle, id: String) -> Result<(), String> {
    actions::open_account(&app, &id)
}

#[tauri::command]
pub fn show_main(app: AppHandle, panel: Option<String>) {
    tray::show_main(&app, panel.as_deref());
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
pub fn shortcut_errors(app: AppHandle) -> Vec<String> {
    settings::shortcut_errors(&app)
}

#[tauri::command]
pub fn browser_view_status(view: State<server::BrowserView>) -> server::Status {
    view.status()
}

#[tauri::command]
pub fn open_browser_view(view: State<server::BrowserView>) -> Result<(), String> {
    if !view.status().running {
        return Err("Turn on the browser view first.".into());
    }
    platform::open_url(&view.pairing_url())
}

#[tauri::command]
pub fn reset_browser_view_link(app: AppHandle) -> server::Status {
    server::reset_token(&app);
    app.state::<server::BrowserView>().status()
}
