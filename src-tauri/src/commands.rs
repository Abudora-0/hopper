//! Thin handlers the front end calls. Logic lives in TypeScript or in actions.rs.

use serde_json::Value;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::store::{Snapshot, Store};
use crate::briefs::Briefs;
use crate::spaces::{self, Spaces};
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
pub fn open_account(app: AppHandle, id: String, sign_in: bool) -> Result<(), String> {
    if sign_in { actions::sign_in(&app, &id) } else { actions::open_account(&app, &id) }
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

/// Folder work can take a while, so it stays off the main thread.
async fn with_spaces<T: Send + 'static>(
    app: AppHandle,
    work: impl FnOnce(&Spaces) -> T + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || work(&app.state::<Spaces>())).await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn spaces_info(app: AppHandle) -> Result<spaces::Info, String> {
    with_spaces(app, Spaces::info).await
}

#[tauri::command]
pub async fn clean_spaces(app: AppHandle) -> Result<spaces::Cleanup, String> {
    with_spaces(app, Spaces::clean).await?
}

/// Asks for a folder and moves the spaces there, or back to the default.
/// False when the folder dialog was closed without a choice.
#[tauri::command]
pub async fn move_spaces(app: AppHandle, to_default: bool) -> Result<bool, String> {
    let dialog = app.clone();
    with_spaces(app, move |spaces| {
        if to_default {
            return spaces.move_to(None).map(|()| true);
        }
        let picked = dialog.dialog().file().set_title("Choose where to keep your spaces").blocking_pick_folder();
        let Some(folder) = picked else { return Ok(false) };
        let folder = folder.into_path().map_err(|e| e.to_string())?;
        spaces.move_to(Some(&folder)).map(|()| true)
    })
    .await?
}

#[tauri::command]
pub fn show_spaces_folder(spaces: State<Spaces>) -> Result<(), String> {
    let folder = spaces.root();
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    platform::open(&folder.to_string_lossy())
}
