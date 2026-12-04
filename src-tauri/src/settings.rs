//! Applies the settings that live outside the webview: global shortcuts and
//! start with OS. Re-applied only when they change.

use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::store::{SettingsView, Shortcuts, Store};
use crate::{actions, tray};

#[derive(Default)]
pub struct Applied {
    settings: Mutex<Option<SettingsView>>,
    shortcuts: Mutex<Option<(Option<Shortcut>, Option<Shortcut>)>>,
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
    *last = Some(settings);
}

fn register_shortcuts(app: &AppHandle, shortcuts: &Shortcuts) {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let mut errors = Vec::new();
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
    let hop = register("Hop to next", &shortcuts.hop);
    let switcher = register("Open the switcher", &shortcuts.switcher);
    *app.state::<Applied>().shortcuts.lock().unwrap() = Some((hop, switcher));
    let _ = app.emit("shortcut-errors", errors);
}

pub fn on_shortcut(app: &AppHandle, shortcut: &Shortcut, state: ShortcutState) {
    if state != ShortcutState::Pressed {
        return;
    }
    let current = *app.state::<Applied>().shortcuts.lock().unwrap();
    let Some((hop, switcher)) = current else { return };
    if hop.as_ref() == Some(shortcut) {
        actions::hop_next(app);
    } else if switcher.as_ref() == Some(shortcut) {
        tray::toggle_switcher(app);
    }
}
