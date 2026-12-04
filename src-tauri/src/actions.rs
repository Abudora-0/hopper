//! Things Hopper does on its own, without a window: launching accounts,
//! hopping from the shortcut, notifications, and reacting to data changes.

use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::store::{Store, now_ms};
use crate::{hop, platform, scheduler, settings, tray};

pub fn open_account(app: &AppHandle, id: &str) -> Result<(), String> {
    let store = app.state::<Store>();
    let view = store.view();
    let account = view.accounts.iter().find(|a| a.id == id).ok_or("That account no longer exists.")?;
    let url = account
        .url_override
        .clone()
        .filter(|u| !u.is_empty())
        .or_else(|| view.provider(&account.provider).map(|p| p.url.clone()))
        .ok_or("This account's provider has no link.")?;

    platform::launch(&account.browser, &account.profile_dir, &url)?;

    let now = now_ms();
    let provider = account.provider.clone();
    let revision = store.update(|data| {
        if let Some(accounts) = data.get_mut("accounts").and_then(Value::as_array_mut) {
            for a in accounts.iter_mut().filter(|a| a["id"] == id) {
                a["lastUsedAt"] = json!(now);
            }
        }
        if let Some(ui) = data.get_mut("ui").and_then(Value::as_object_mut) {
            ui.insert("lastProvider".into(), json!(provider));
        }
    })?;
    data_changed(app, revision);
    Ok(())
}

/// Opens the next Ready account for the provider last used in the UI.
pub fn hop_next(app: &AppHandle) {
    let view = app.state::<Store>().view();
    let now = now_ms();
    let provider = view.ui.last_provider.clone();
    let name = view.provider_name(&provider);
    match hop::pick_next(&view, &provider, view.ui.tag_filter.as_deref(), now) {
        Some(account) => {
            if let Err(e) = open_account(app, &account.id.clone()) {
                notify(app, "Could not hop", &e);
            }
        }
        None => {
            let body = match hop::next_reset(&view, now) {
                Some(t) => format!("The next one is back in {}.", duration_text(t - now)),
                None => "Add an account in Hopper first.".into(),
            };
            notify(app, &format!("No {name} account is ready"), &body);
        }
    }
}

pub fn notify(app: &AppHandle, title: &str, body: &str) {
    let sound = app.state::<Store>().view().settings.play_sound;
    let mut builder = app.notification().builder().title(title).body(body);
    if sound {
        builder = builder.sound("Default");
    }
    let _ = builder.show();
}

/// Everything that follows a change to hopper.json, whoever made it.
pub fn data_changed(app: &AppHandle, revision: u64) {
    let _ = app.emit("data-changed", revision);
    scheduler::nudge(app);
    settings::apply(app);
    tray::refresh_tooltip(app);
}

/// "41 min", "4 h 05 m".
pub fn duration_text(ms: i64) -> String {
    let total_min = (ms.max(0) + 59_999) / 60_000;
    let (h, m) = (total_min / 60, total_min % 60);
    if h == 0 { format!("{m} min") } else { format!("{h} h {m:02} m") }
}
