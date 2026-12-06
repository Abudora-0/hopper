//! Tray icon, its menu, and the on-demand windows. Windows are destroyed when
//! closed so an idle Hopper keeps only the tray in memory.

use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::menu::MenuBuilder;
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::store::{Store, now_ms};
use crate::{actions, hop};

const TRAY_ID: &str = "hopper";

/// When the switcher last closed by losing focus. A tray click right after
/// that is the same click that blurred it, so it should not reopen it.
#[derive(Default)]
pub struct SwitcherBlur(Mutex<Option<Instant>>);

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let menu = MenuBuilder::new(app)
        .text("open", "Open Hopper")
        // Linux tray icons report no clicks, so the switcher needs a menu entry.
        .text("switcher", "Quick switcher")
        .text("hop", "Hop to next")
        .separator()
        .text("quit", "Quit Hopper")
        .build()?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(app.default_window_icon().cloned().expect("bundle icon"))
        .tooltip("Hopper")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open" => show_main(app, None),
            "switcher" => toggle_switcher(app),
            "hop" => actions::hop_next(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                toggle_switcher(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

pub fn show_main(app: &AppHandle, panel: Option<&str>) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        if let Some(p) = panel {
            let _ = w.emit("open-panel", p);
        }
        return;
    }
    let panel_js = serde_json::to_string(&panel).unwrap_or_else(|_| "null".into());
    let window = match WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Hopper")
        .inner_size(1280.0, 820.0)
        .min_inner_size(960.0, 620.0)
        .visible(false)
        .initialization_script(format!("window.__HOPPER_PANEL__ = {panel_js};"))
        .build()
    {
        Ok(w) => w,
        Err(e) => {
            eprintln!("main window: {e}");
            return;
        }
    };
    fit_to_screen(&window);
    let _ = window.show();
    let _ = window.set_focus();
}

/// Shrinks the default size on small screens so the dock is never cut off.
fn fit_to_screen(window: &tauri::WebviewWindow) {
    let Ok(Some(monitor)) = window.current_monitor() else { return };
    let area = monitor.work_area().size.to_logical::<f64>(monitor.scale_factor());
    let width = 1280f64.min(area.width - 48.0).max(960.0);
    let height = 820f64.min(area.height - 48.0).max(620.0);
    let _ = window.set_size(tauri::LogicalSize::new(width, height));
    let _ = window.center();
}

pub fn toggle_switcher(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("switcher") {
        let _ = w.close();
        return;
    }
    let recently_blurred = app
        .state::<SwitcherBlur>()
        .0
        .lock()
        .unwrap()
        .is_some_and(|t| t.elapsed() < Duration::from_millis(300));
    if recently_blurred {
        return;
    }

    let window = match WebviewWindowBuilder::new(app, "switcher", WebviewUrl::App("index.html".into()))
        .title("Hopper")
        .inner_size(360.0, 640.0)
        .resizable(false)
        .decorations(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .visible(false)
        .build()
    {
        Ok(w) => w,
        Err(e) => {
            eprintln!("switcher window: {e}");
            return;
        }
    };
    place_switcher(&window);
    let _ = window.show();
    let _ = window.set_focus();

    let handle = app.clone();
    let w = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::Focused(false) = event {
            // WebView2 taking focus inside the window also reports a blur, so
            // close only if the window is still unfocused a moment later.
            let handle = handle.clone();
            let w = w.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(120));
                if w.is_focused().unwrap_or(false) {
                    return;
                }
                *handle.state::<SwitcherBlur>().0.lock().unwrap() = Some(Instant::now());
                let _ = w.close();
            });
        }
    });
}

/// Bottom right of the primary screen's work area, so it sits above the
/// taskbar like other tray flyouts.
fn place_switcher(window: &WebviewWindow) {
    let (Ok(Some(monitor)), Ok(size)) = (window.primary_monitor(), window.outer_size()) else { return };
    let area = monitor.work_area();
    let margin = (12.0 * monitor.scale_factor()).round() as i32;
    let x = area.position.x + area.size.width as i32 - size.width as i32 - margin;
    let y = area.position.y + area.size.height as i32 - size.height as i32 - margin;
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

pub fn refresh_tooltip(app: &AppHandle) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else { return };
    let view = app.state::<Store>().view();
    let now = now_ms();
    let ready = view.accounts.iter().filter(|a| a.is_ready(now)).count();
    let mut text = format!("Hopper: {ready} of {} ready", view.accounts.len());
    if view.settings.show_next_reset_in_tray
        && let Some(t) = hop::next_reset(&view, now)
    {
        text.push_str(&format!(", next back in {}", actions::duration_text(t - now)));
    }
    let _ = tray.set_tooltip(Some(text));
}
