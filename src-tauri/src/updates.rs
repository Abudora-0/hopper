//! Updates come from the website: latest.json there names the newest version
//! and its installer, which must be signed with the key built into Hopper.

use std::fs;
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::actions;
use crate::spaces::Spaces;
use crate::store::Store;

const FIRST_CHECK: Duration = Duration::from_secs(20);
/// Hopper can sit in the tray for days, so one check at start is not enough.
const CHECK_EVERY: Duration = Duration::from_secs(6 * 60 * 60);
const IDLE_POLL: Duration = Duration::from_secs(30);
/// Tells the next start whether an update should bring the window back.
const RESTART_NOTE: &str = "restart-after-update";

/// The update found by the last check, kept until it is installed.
#[derive(Default)]
pub struct Pending(Mutex<Option<Update>>);

#[derive(Serialize, Clone)]
pub struct UpdateInfo {
    pub version: String,
    pub notes: String,
}

pub async fn check(app: &AppHandle) -> Result<Option<UpdateInfo>, String> {
    let update = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| {
        eprintln!("updater: {e}");
        "Could not reach the Hopper website to check for updates. Try again later.".to_string()
    })?;
    let info = update
        .as_ref()
        .map(|u| UpdateInfo { version: u.version.clone(), notes: u.body.clone().unwrap_or_default() });
    *app.state::<Pending>().0.lock().unwrap() = update;
    Ok(info)
}

fn pending(app: &AppHandle) -> Option<Update> {
    app.state::<Pending>().0.lock().unwrap().clone()
}

/// Downloads and runs the installer, which closes Hopper and opens the new version.
pub async fn install(app: &AppHandle) -> Result<(), String> {
    let update = pending(app).ok_or("Check for updates first.")?;
    let bytes = update.download(|_, _| {}, || {}).await.map_err(failed)?;
    run_installer(app, &update, bytes, false)?;
    app.restart();
}

fn failed(e: tauri_plugin_updater::Error) -> String {
    format!("Could not install the update: {e}")
}

/// On Windows this does not return: the installer takes over from here.
fn run_installer(app: &AppHandle, update: &Update, bytes: Vec<u8>, hidden: bool) -> Result<(), String> {
    let note = app.path().app_data_dir().map_err(|e| e.to_string())?.join(RESTART_NOTE);
    let _ = fs::write(&note, if hidden { "hidden" } else { "show" });
    update.install(bytes).map_err(|e| {
        let _ = fs::remove_file(&note);
        failed(e)
    })
}

/// Whether the update that just restarted Hopper wants it hidden in the tray.
/// None on a normal start.
pub fn take_restart_note(dir: &Path) -> Option<bool> {
    let path = dir.join(RESTART_NOTE);
    let note = fs::read_to_string(&path).ok()?;
    let _ = fs::remove_file(path);
    Some(note == "hidden")
}

/// A dev build never installs by itself, so it cannot replace the real app.
fn installs_by_itself(app: &AppHandle) -> bool {
    let settings = app.state::<Store>().view().settings;
    !cfg!(debug_assertions) && settings.check_for_updates && settings.auto_update
}

fn window_open(app: &AppHandle) -> bool {
    app.webview_windows().values().any(|w| w.is_visible().unwrap_or(false))
}

/// Installing restarts Hopper, so it waits until no window is open.
async fn install_when_idle(app: &AppHandle, update: Update) -> Result<(), String> {
    let bytes = update.download(|_, _| {}, || {}).await.map_err(failed)?;
    while window_open(app) || app.state::<Spaces>().is_moving() {
        tokio::time::sleep(IDLE_POLL).await;
        if !installs_by_itself(app) {
            return Ok(());
        }
    }
    run_installer(app, &update, bytes, true)
}

fn announce(app: &AppHandle, info: &UpdateInfo) {
    let hint = if !installs_by_itself(app) {
        "Open Settings, then About, to install it."
    } else if window_open(app) {
        "It installs once you close Hopper's window."
    } else {
        "Installing it now. Hopper will be back in a moment."
    };
    let _ = app.emit("update-available", info.clone());
    actions::notify(app, &format!("Hopper {} is available", info.version), hint);
}

/// Checks a little after start, so it never slows down opening Hopper, then now and again.
pub fn watch(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK).await;
        let mut announced = None;
        loop {
            if app.state::<Store>().view().settings.check_for_updates
                && let Ok(Some(info)) = check(&app).await
            {
                if announced.as_ref() != Some(&info.version) {
                    announce(&app, &info);
                    announced = Some(info.version);
                }
                if let Some(update) = pending(&app).filter(|_| installs_by_itself(&app))
                    && let Err(e) = install_when_idle(&app, update).await
                {
                    eprintln!("updater: {e}");
                }
            }
            tokio::time::sleep(CHECK_EVERY).await;
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_restart_note_is_read_once() {
        let dir = std::env::temp_dir().join(format!("hopper-note-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        assert_eq!(take_restart_note(&dir), None);
        fs::write(dir.join(RESTART_NOTE), "hidden").unwrap();
        assert_eq!(take_restart_note(&dir), Some(true));
        assert_eq!(take_restart_note(&dir), None);
        fs::remove_dir_all(dir).unwrap();
    }
}
