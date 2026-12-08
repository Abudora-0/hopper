//! Thin handlers the front end calls. Logic lives in TypeScript or in actions.rs.

use serde_json::Value;
use tauri::{AppHandle, Manager, State};

use crate::store::{Snapshot, Store};
use crate::briefs::Briefs;
use crate::{actions, platform, server, settings, tray, updates};

#[tauri::command]
pub fn get_data(store: State<Store>) -> Snapshot {
    store.snapshot()
}

#[tauri::command]
pub fn save_data(app: AppHandle, data: Value, base_revision: u64) -> Result<u64, String> {
    actions::save_data(&app, data, base_revision)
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
pub fn shortcut_errors(app: AppHandle) -> Vec<settings::ShortcutError> {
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
    platform::open(&view.pairing_url())
}

#[tauri::command]
pub fn reset_browser_view_link(app: AppHandle) -> server::Status {
    server::reset_token(&app);
    app.state::<server::BrowserView>().status()
}

#[tauri::command]
pub fn read_brief(briefs: State<Briefs>, id: String) -> Result<String, String> {
    briefs.read(&id)
}

#[tauri::command]
pub fn write_brief(app: AppHandle, briefs: State<Briefs>, id: String, text: String) -> Result<(), String> {
    briefs.write(&app, &id, &text)
}

#[tauri::command]
pub fn delete_brief(app: AppHandle, briefs: State<Briefs>, id: String) -> Result<(), String> {
    briefs.delete(&app, &id)
}

#[tauri::command]
pub fn show_briefs_folder(briefs: State<Briefs>) -> Result<(), String> {
    std::fs::create_dir_all(briefs.dir()).map_err(|e| e.to_string())?;
    platform::open(&briefs.dir().to_string_lossy())
}

#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<updates::UpdateInfo>, String> {
    updates::check(&app).await
}

#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
    updates::install(&app).await
}

/// Opens a web page in the default browser, e.g. the website from About.
#[tauri::command]
pub fn open_link(url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https links can be opened.".into());
    }
    platform::open(&url)
}
