//! Applies the settings that live outside the webview: global shortcuts,
//! start with OS and the browser view. Re-applied only when they change.

use std::sync::Mutex;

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
    errors: Mutex<Vec<String>>,
}

#[derive(Clone, Copy)]
struct Registered {
    hop: Option<Shortcut>,
    switcher: Option<Shortcut>,
    shuttle: Option<Shortcut>,
}

pub fn shortcut_errors(app: &AppHandle) -> Vec<String> {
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
    let mut errors: Vec<String> = platform::shortcut_limitation().into_iter().map(String::from).collect();
    let mut register = |label: &str, text: &str| -> Option<Shortcut> {
        if text.is_empty() {
            return None;
        }
        let parsed = match text.parse::<Shortcut>() {
            Ok(s) => s,
            Err(e) => {
                errors.push(format!("{label}: {e}"));
                return None;
            }
        };
        match gs.register(parsed) {
            Ok(()) => Some(parsed),
            Err(e) => {
                errors.push(format!("{label} ({text}) is taken by another app: {e}"));
                None
            }
        }
    };
    let registered = Registered {
        hop: register("Hop to next", &shortcuts.hop),
        switcher: register("Open the switcher", &shortcuts.switcher),
        shuttle: register("Wrap copied reply", &shortcuts.shuttle),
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
