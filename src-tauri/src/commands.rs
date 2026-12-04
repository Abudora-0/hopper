//! Thin handlers the front end calls. Logic lives in TypeScript or in actions.rs.

use serde_json::Value;
use tauri::{AppHandle, State};

use crate::store::{Snapshot, Store};
use crate::{actions, platform, tray};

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
