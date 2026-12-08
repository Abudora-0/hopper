//! Updates come from the website: latest.json there names the newest version
//! and its installer, which must be signed with the key built into Hopper.

use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::actions;
use crate::store::Store;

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

/// Downloads and runs the installer, which closes Hopper and opens the new version.
pub async fn install(app: &AppHandle) -> Result<(), String> {
    let update = app.state::<Pending>().0.lock().unwrap().take().ok_or("Check for updates first.")?;
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| format!("Could not install the update: {e}"))?;
    app.restart();
}

/// A quiet check a little after start, so it never slows down opening Hopper.
pub fn check_later(app: &AppHandle) {
    if !app.state::<Store>().view().settings.check_for_updates {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(20)).await;
        if let Ok(Some(info)) = check(&app).await {
            let _ = app.emit("update-available", info.clone());
            actions::notify(
                &app,
                &format!("Hopper {} is available", info.version),
                "Open Settings, then About, to install it.",
            );
        }
    });
}
