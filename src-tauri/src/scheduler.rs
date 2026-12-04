//! Sleeps until the next resetAt and sends a "ready again" notification.
//! Runs in Rust so it works while every window is closed.

use std::sync::Mutex;
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};

use crate::store::{Store, now_ms};
use crate::{actions, hop, tray};

pub struct Scheduler(Mutex<Sender<()>>);

const IDLE_WAKE: Duration = Duration::from_secs(60);

pub fn start(app: &AppHandle) {
    let (tx, rx) = mpsc::channel::<()>();
    app.manage(Scheduler(Mutex::new(tx)));
    let app = app.clone();
    std::thread::spawn(move || {
        // Cooldowns that ended while Hopper was closed are not announced.
        let mut last_check = now_ms();
        loop {
            let view = app.state::<Store>().view();
            let now = now_ms();
            // Wake at the next reset, or every minute to refresh the tray tooltip.
            let wait = hop::next_reset(&view, now)
                .map(|t| Duration::from_millis((t - now).max(0) as u64))
                .map_or(IDLE_WAKE, |d| d.min(IDLE_WAKE));
            match rx.recv_timeout(wait) {
                Ok(()) | Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break,
            }

            let view = app.state::<Store>().view();
            let now = now_ms();
            let due: Vec<_> = view
                .accounts
                .iter()
                .filter(|a| a.reset_at.is_some_and(|t| t > last_check && t <= now))
                .collect();
            if !due.is_empty() {
                if view.settings.notify_on_ready {
                    for a in &due {
                        let provider = view.provider_name(&a.provider);
                        actions::notify(&app, &format!("{} is ready", a.label), &format!("Your {provider} account can be used again."));
                    }
                }
                let _ = app.emit("accounts-ready", ());
            }
            tray::refresh_tooltip(&app);
            last_check = now;
        }
    });
}

pub fn nudge(app: &AppHandle) {
    if let Some(s) = app.try_state::<Scheduler>() {
        let _ = s.0.lock().unwrap().send(());
    }
}
