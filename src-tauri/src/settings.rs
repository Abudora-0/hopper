//! Applies the settings that live outside the webview: global shortcuts,
//! start with OS and the browser view. Re-applied only when they change.

use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::store::{SettingsView, Shortcuts, Store};
use crate::{actions, platform, server, tray};

#[derive(Default)]
pub struct Applied {
    settings: Mutex<Option<SettingsView>>,
    shortcuts: Mutex<Option<Registered>>,
    /// Kept so windows opened later can still show why a shortcut failed.
    errors: Mutex<Vec<ShortcutError>>,
}

#[derive(Clone, Copy)]
struct Registered {
    hop: Option<Shortcut>,
    switcher: Option<Shortcut>,
    shuttle: Option<Shortcut>,
}

/// Why a shortcut is not active. `field` names the setting, or is None
/// when no shortcut can work at all.
#[derive(Clone, Serialize)]
pub struct ShortcutError {
    field: Option<&'static str>,
    message: String,
}

pub fn shortcut_errors(app: &AppHandle) -> Vec<ShortcutError> {
    app.state::<Applied>().errors.lock().unwrap().clone()
}

pub fn apply(app: &AppHandle) {
    let settings = app.state::<Store>().view().settings;
    let applied = app.state::<Applied>();
    let mut last = applied.settings.lock().unwrap();
    if last.as_ref() == Some(&settings) {
        return;
    }
    if last.as_ref().map(|s| &s.shortcuts) != Some(&settings.shortcuts) {
        register_shortcuts(app, &settings.shortcuts);
    }
    if last.as_ref().map(|s| s.start_with_os) != Some(settings.start_with_os) {
        let autolaunch = app.autolaunch();
        let result = if settings.start_with_os { autolaunch.enable() } else { autolaunch.disable() };
        if let Err(e) = result {
            eprintln!("autostart: {e}");
        }
    }
    if last.as_ref().map(|s| s.browser_view) != Some(settings.browser_view) {
        server::set_enabled(app, settings.browser_view);
    }
    *last = Some(settings);
}

fn register_shortcuts(app: &AppHandle, shortcuts: &Shortcuts) {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut errors: Vec<ShortcutError> = platform::shortcut_limitation()
        .map(|m| ShortcutError { field: None, message: m.into() })
        .into_iter()
        .collect();
    let mut active: Vec<(Shortcut, &str)> = Vec::new();
    let mut register = |field: &'static str, label: &'static str, text: &str| -> Option<Shortcut> {
        if text.is_empty() {
            return None;
        }
        let mut fail = |message: String| errors.push(ShortcutError { field: Some(field), message });
        let Ok(parsed) = text.parse::<Shortcut>() else {
            fail(format!("Hopper does not understand {text}. Record it again."));
            return None;
        };
        if let Some((_, other)) = active.iter().find(|(s, _)| *s == parsed) {
            fail(format!("Already used for \"{other}\". Pick a different one."));
            return None;
        }
        match gs.register(parsed) {
            Ok(()) => {
                active.push((parsed, label));
                Some(parsed)
            }
            Err(e) => {
                eprintln!("shortcut {text}: {e}");
                fail("Another app already uses this shortcut. Pick a different one.".into());
                None
            }
        }
    };
    let registered = Registered {
        hop: register("hop", "Hop to next available", &shortcuts.hop),
        switcher: register("switcher", "Open the switcher", &shortcuts.switcher),
        shuttle: register("shuttle", "Wrap copied reply as context", &shortcuts.shuttle),
    };
    let applied = app.state::<Applied>();
    *applied.shortcuts.lock().unwrap() = Some(registered);
    *applied.errors.lock().unwrap() = errors.clone();
    let _ = app.emit("shortcut-errors", errors);
}

pub fn on_shortcut(app: &AppHandle, shortcut: &Shortcut, state: ShortcutState) {
    if state != ShortcutState::Pressed {
        return;
    }
    let current = *app.state::<Applied>().shortcuts.lock().unwrap();
    let Some(registered) = current else { return };
    if registered.hop.as_ref() == Some(shortcut) {
        actions::hop_next(app);
    } else if registered.switcher.as_ref() == Some(shortcut) {
        tray::toggle_switcher(app);
    } else if registered.shuttle.as_ref() == Some(shortcut) {
        actions::shuttle(app);
    }
}
