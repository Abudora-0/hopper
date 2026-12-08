//! Usage limits noticed in private spaces. Hopper loads a small extension into
//! Brave and Edge spaces that watches for the limit message and posts the reset
//! time here. The token it sends is written into the space itself, so web pages
//! cannot set cooldowns.

use std::collections::HashMap;
use std::fs;
use std::net::{Ipv4Addr, TcpListener as StdListener};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use axum::extract::{Request, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::{AppHandle, Manager};

use crate::actions::{self, duration_text};
use crate::server::{on_main, read_token, same_bytes};
use crate::store::{AccountView, Store, now_ms};

pub const PORT: u16 = 47822;

const FILES: [(&str, &str); 3] = [
    ("content.js", include_str!("../../extension/content.js")),
    ("background.js", include_str!("../../extension/background.js")),
    ("limit.js", include_str!("../../extension/limit.js")),
];

const MINUTE: i64 = 60_000;
/// A reset further away than this is a misread.
const MAX_AHEAD: i64 = 8 * 24 * 60 * MINUTE;
/// Reports for the same account this soon after one are ignored, e.g. after a reload.
const QUIET: i64 = 10 * MINUTE;

pub struct Bridge {
    token: String,
    last_report: Mutex<HashMap<String, i64>>,
}

impl Bridge {
    pub fn new(dir: &Path) -> Self {
        Bridge { token: read_token(&dir.join("limit-bridge.token")), last_report: Mutex::default() }
    }
}

/// The sites whose limit messages the extension knows.
fn site_patterns(provider: &str) -> Option<&'static [&'static str]> {
    match provider {
        "claude" => Some(&["https://claude.ai/*"]),
        "chatgpt" => Some(&["https://chatgpt.com/*", "https://chat.openai.com/*"]),
        "gemini" => Some(&["https://gemini.google.com/*"]),
        _ => None,
    }
}

/// Writes the extension into the account's space and returns its folder, or
/// None when the space should open without it.
pub fn prepare_extension(app: &AppHandle, account: &AccountView, space: &Path) -> Option<PathBuf> {
    if !app.state::<Store>().view().settings.auto_limit || account.browser == "firefox" {
        return None;
    }
    let matches = site_patterns(&account.provider)?;
    let manifest = json!({
        "manifest_version": 3,
        "name": "Hopper limit watcher",
        "version": env!("CARGO_PKG_VERSION"),
        "description": "Tells Hopper when this account hits its usage limit. Reads only the limit message.",
        "background": { "service_worker": "background.js", "type": "module" },
        "content_scripts": [{ "matches": matches, "js": ["content.js"], "run_at": "document_idle" }],
        "host_permissions": [format!("http://127.0.0.1:{PORT}/*")],
    });
    let config = json!({ "port": PORT, "token": app.state::<Bridge>().token, "accountId": account.id });
    let dir = space.join("hopper-extension");
    let write = || -> std::io::Result<()> {
        fs::create_dir_all(&dir)?;
        fs::write(dir.join("manifest.json"), manifest.to_string())?;
        fs::write(dir.join("config.json"), config.to_string())?;
        for (name, text) in FILES {
            fs::write(dir.join(name), text)?;
        }
        Ok(())
    };
    match write() {
        Ok(()) => Some(dir),
        Err(e) => {
            eprintln!("limit extension: {e}");
            None
        }
    }
}

pub fn start(app: &AppHandle) {
    let listener = match StdListener::bind((Ipv4Addr::LOCALHOST, PORT)) {
        Ok(l) => l,
        Err(e) => {
            // Limits can still be set by hand.
            eprintln!("limit bridge: port {PORT}: {e}");
            return;
        }
    };
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let listener = match listener.set_nonblocking(true).and_then(|()| tokio::net::TcpListener::from_std(listener)) {
            Ok(l) => l,
            Err(e) => return eprintln!("limit bridge: {e}"),
        };
        let router = Router::new()
            .route("/limit", post(receive))
            .layer(middleware::from_fn_with_state(app.clone(), guard))
            .with_state(app);
        if let Err(e) = axum::serve(listener, router).await {
            eprintln!("limit bridge: {e}");
        }
    });
}

/// Only the extension may post: right host, no web page origin, and the token.
async fn guard(State(app): State<AppHandle>, req: Request, next: Next) -> Response {
    if allowed(&app.state::<Bridge>().token, req.headers()) {
        next.run(req).await
    } else {
        StatusCode::FORBIDDEN.into_response()
    }
}

fn allowed(expected: &str, headers: &HeaderMap) -> bool {
    let text = |name| headers.get(name).and_then(|v| v.to_str().ok());
    let host_ok = text(header::HOST).is_some_and(|h| h == format!("127.0.0.1:{PORT}"));
    let from_page = text(header::ORIGIN).is_some_and(|o| o.starts_with("http://") || o.starts_with("https://"));
    let token = text(header::AUTHORIZATION).and_then(|v| v.strip_prefix("Bearer "));
    host_ok && !from_page && token.is_some_and(|t| same_bytes(t.as_bytes(), expected.as_bytes()))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    account_id: String,
    reset_at: Option<i64>,
}

async fn receive(State(app): State<AppHandle>, Json(report): Json<Report>) -> StatusCode {
    match on_main(&app, move |app| apply(app, report)).await {
        Ok(()) => StatusCode::NO_CONTENT,
        Err((status, _)) => status,
    }
}

fn apply(app: &AppHandle, report: Report) {
    let store = app.state::<Store>();
    let view = store.view();
    let now = now_ms();
    let Some(account) = view.accounts.iter().find(|a| a.id == report.account_id && a.space) else {
        return;
    };
    if !view.settings.auto_limit || !account.is_ready(now) {
        return;
    }
    let bridge = app.state::<Bridge>();
    {
        let mut last = bridge.last_report.lock().unwrap();
        if last.get(&account.id).is_some_and(|t| now - t < QUIET) {
            return;
        }
        last.insert(account.id.clone(), now);
    }

    let title = format!("{} hit its {} limit", account.label, view.provider_name(&account.provider));
    let Some(reset_at) = report.reset_at.filter(|t| *t > now && *t <= now + MAX_AHEAD) else {
        actions::notify(app, &title, "Hopper could not read when it resets. Press Limit hit to set the time.");
        return;
    };
    let revision = store.update(|data| {
        if let Some(accounts) = data.get_mut("accounts").and_then(Value::as_array_mut) {
            for a in accounts.iter_mut().filter(|a| a["id"] == account.id.as_str()) {
                a["resetAt"] = json!(reset_at);
                a["cooldownStartedAt"] = json!(now);
            }
        }
    });
    match revision {
        Ok(revision) => {
            actions::data_changed(app, revision);
            let body = format!("Resting for {}. Hop opens the next ready account.", duration_text(reset_at - now));
            actions::notify(app, &title, &body);
        }
        Err(e) => eprintln!("limit bridge: {e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    #[test]
    fn only_the_extension_may_post() {
        let token = "a".repeat(64);
        let headers = |origin: Option<&'static str>, auth: &str| {
            let mut h = HeaderMap::new();
            h.insert(header::HOST, HeaderValue::from_str(&format!("127.0.0.1:{PORT}")).unwrap());
            h.insert(header::AUTHORIZATION, HeaderValue::from_str(auth).unwrap());
            if let Some(o) = origin {
                h.insert(header::ORIGIN, HeaderValue::from_static(o));
            }
            h
        };
        let bearer = format!("Bearer {token}");
        assert!(allowed(&token, &headers(Some("chrome-extension://abc"), &bearer)));
        assert!(allowed(&token, &headers(None, &bearer)));
        assert!(!allowed(&token, &headers(Some("https://evil.example"), &bearer)));
        assert!(!allowed(&token, &headers(None, "Bearer wrong")));
    }
}
