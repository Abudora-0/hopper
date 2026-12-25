//! Things Hopper does on its own, without a window: launching accounts,
//! hopping and the clipboard shuttle from shortcuts, notifications, and
//! reacting to data changes.

use std::sync::Mutex;

use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::platform::{Place, SIGN_IN_SIZE, SpaceWindow};
use crate::spaces::Spaces;
use crate::store::{AccountView, Store, now_ms};
use crate::{hop, limits, platform, scheduler, settings, tray};

pub fn open_account(app: &AppHandle, id: &str) -> Result<(), String> {
    launch_account(app, id, false)
}

/// Like opening, but a private space shows just the sign-in page in a small window.
pub fn sign_in(app: &AppHandle, id: &str) -> Result<(), String> {
    launch_account(app, id, true)
}

fn launch_account(app: &AppHandle, id: &str, signing_in: bool) -> Result<(), String> {
    let store = app.state::<Store>();
    let view = store.view();
    let account = view.accounts.iter().find(|a| a.id == id).ok_or("That account no longer exists.")?;
    let url = account
        .url_override
        .clone()
        .filter(|u| !u.is_empty())
        .or_else(|| sign_in_url(&account.provider).filter(|_| signing_in && account.space))
        .or_else(|| gemini_url(account))
        .or_else(|| view.provider(&account.provider).map(|p| p.url.clone()))
        .ok_or("This account's provider has no link.")?;
    // The URL goes on the browser's command line, so anything else could pass as a flag.
    let lower = url.to_ascii_lowercase();
    if !lower.starts_with("https://") && !lower.starts_with("http://") {
        return Err(format!("{url} is not a web address Hopper can open."));
    }

    let space = if account.space { Some(app.state::<Spaces>().path(account)?) } else { None };
    let place = space.as_deref().map_or(Place::Profile(&account.profile_dir), Place::Space);
    let extension = space.as_deref().and_then(|dir| limits::prepare_extension(app, account, dir));
    let window = if signing_in { centered_window(app) } else { SpaceWindow::Full };
    platform::launch(&account.browser, place, &url, &account.container, extension.as_deref(), window)?;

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

fn sign_in_url(provider: &str) -> Option<String> {
    let url = match provider {
        "claude" => "https://claude.ai/login",
        "chatgpt" => "https://chatgpt.com/auth/login",
        "gemini" => "https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fgemini.google.com%2Fapp",
        _ => return None,
    };
    Some(url.into())
}

/// Where the sign-in window goes: the middle of the main screen.
fn centered_window(app: &AppHandle) -> SpaceWindow {
    let (width, height) = SIGN_IN_SIZE;
    let Ok(Some(monitor)) = app.primary_monitor() else { return SpaceWindow::SignIn { x: 100, y: 60 } };
    let area = monitor.work_area();
    let scale = monitor.scale_factor();
    let origin = area.position.to_logical::<f64>(scale);
    let size = area.size.to_logical::<f64>(scale);
    SpaceWindow::SignIn {
        x: (origin.x + (size.width - f64::from(width)).max(0.0) / 2.0) as i32,
        y: (origin.y + (size.height - f64::from(height)).max(0.0) / 2.0) as i32,
    }
}

/// Google keeps several accounts signed in to one profile and numbers them,
/// so each Gemini account can share a profile and open its own number.
fn gemini_url(account: &AccountView) -> Option<String> {
    let n = account.google_account.filter(|_| account.provider == "gemini")?;
    Some(format!("https://gemini.google.com/u/{n}/app"))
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

const SHUTTLE_HEADER: &str = "Context from another AI assistant. Use it as background for what I ask next:";

/// Clipboard shuttle: wraps the copied reply so the next assistant knows where
/// it came from. Runs only when the user presses its shortcut.
pub fn shuttle(app: &AppHandle) {
    // Kept alive: on X11 the copied text disappears when its owner is dropped.
    static CLIPBOARD: Mutex<Option<arboard::Clipboard>> = Mutex::new(None);
    let mut slot = CLIPBOARD.lock().unwrap();
    if slot.is_none() {
        *slot = arboard::Clipboard::new().ok();
    }
    let Some(clipboard) = slot.as_mut() else {
        notify(app, "Could not reach the clipboard", "Try again in a moment.");
        return;
    };
    let text = clipboard.get_text().unwrap_or_default();
    let text = text.trim();
    if text.is_empty() {
        notify(app, "Nothing to wrap", "Copy an assistant's reply first, then press the shortcut again.");
        return;
    }
    if text.starts_with(SHUTTLE_HEADER) {
        notify(app, "Already wrapped", "The copied text is ready to paste.");
        return;
    }
    match clipboard.set_text(format!("{SHUTTLE_HEADER}\n\n<context>\n{text}\n</context>\n")) {
        Ok(()) => notify(app, "Ready to paste", "The copied reply is wrapped as context from another assistant."),
        Err(e) => notify(app, "Could not wrap the reply", &e.to_string()),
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
/// Saves the UI's data and removes the private spaces it no longer uses.
pub fn save_data(app: &AppHandle, data: Value, base_revision: u64) -> Result<u64, String> {
    let store = app.state::<Store>();
    let before = store.view();
    let revision = store.save(data, base_revision)?;
    app.state::<Spaces>().prune(&before, &store.view());
    data_changed(app, revision);
    Ok(revision)
}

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
