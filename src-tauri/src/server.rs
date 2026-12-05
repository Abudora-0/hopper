//! Browser view: the same UI plus a small JSON API on 127.0.0.1, for a browser
//! tab or an installed PWA. It only runs while Hopper does, and only when
//! turned on in Settings.
//!
//! Any web page can send requests to localhost, so the server listens on the
//! loopback address only, rejects foreign Host and Origin headers (DNS
//! rebinding, cross-site requests), sends no CORS headers, and every API call
//! needs the per-install token.

use std::convert::Infallible;
use std::fs;
use std::net::{Ipv4Addr, TcpListener as StdListener};
use std::path::PathBuf;
use std::sync::Mutex;

use axum::extract::{Path, Request, State};
use axum::http::{HeaderValue, StatusCode, Uri, header};
use axum::middleware::{self, Next};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{Stream, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Listener, Manager};
use tokio::sync::broadcast::error::RecvError;
use tokio::sync::{broadcast, oneshot, watch};

use crate::store::{Snapshot, Store};
use crate::briefs::Briefs;
use crate::{actions, platform, settings};

pub const PORT: u16 = 47821;

/// Events forwarded to browser tabs, mirroring what the windows listen to.
const EVENTS: [&str; 4] = ["data-changed", "accounts-ready", "shortcut-errors", "brief-changed"];

const CSP: &str = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; \
    font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; \
    frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

pub struct BrowserView {
    token_path: PathBuf,
    inner: Mutex<Inner>,
    events: broadcast::Sender<(&'static str, String)>,
}

struct Inner {
    token: String,
    /// Dropping it stops the server and closes open event streams.
    stop: Option<watch::Sender<()>>,
    error: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub running: bool,
    pub url: String,
    pub error: Option<String>,
}

impl BrowserView {
    pub fn new(app: &AppHandle, dir: PathBuf) -> Self {
        let token_path = dir.join("browser-view.token");
        let token = fs::read_to_string(&token_path)
            .ok()
            .map(|t| t.trim().to_string())
            .filter(|t| t.len() == 64)
            .unwrap_or_else(|| write_new_token(&token_path));
        let (events, _) = broadcast::channel(32);
        for name in EVENTS {
            let tx = events.clone();
            app.listen_any(name, move |event| {
                let _ = tx.send((name, event.payload().to_string()));
            });
        }
        BrowserView { token_path, inner: Mutex::new(Inner { token, stop: None, error: None }), events }
    }

    pub fn status(&self) -> Status {
        let inner = self.inner.lock().unwrap();
        Status { running: inner.stop.is_some(), url: base_url(), error: inner.error.clone() }
    }

    /// The link that pairs a browser: the token rides in the fragment, which
    /// browsers never send to the server or in referrers.
    pub fn pairing_url(&self) -> String {
        format!("{}/#token={}", base_url(), self.inner.lock().unwrap().token)
    }

    fn token(&self) -> String {
        self.inner.lock().unwrap().token.clone()
    }

    fn stop_signal(&self) -> Option<watch::Receiver<()>> {
        self.inner.lock().unwrap().stop.as_ref().map(watch::Sender::subscribe)
    }
}

fn base_url() -> String {
    format!("http://127.0.0.1:{PORT}")
}

fn write_new_token(path: &PathBuf) -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("system random source");
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    if let Some(dir) = path.parent() {
        let _ = fs::create_dir_all(dir);
    }
    if let Err(e) = fs::write(path, &token) {
        eprintln!("browser view token: {e}");
    }
    token
}

pub fn set_enabled(app: &AppHandle, enabled: bool) {
    let view = app.state::<BrowserView>();
    let mut inner = view.inner.lock().unwrap();
    inner.error = None;
    if !enabled {
        inner.stop = None;
        return;
    }
    if inner.stop.is_some() {
        return;
    }
    // Bind here rather than in the task so a busy port is reported right away.
    let listener = match StdListener::bind((Ipv4Addr::LOCALHOST, PORT)) {
        Ok(l) => l,
        Err(e) => {
            inner.error = Some(format!("Port {PORT} is busy, another app may be using it ({e})."));
            return;
        }
    };
    let (stop, stopped) = watch::channel(());
    inner.stop = Some(stop);
    tauri::async_runtime::spawn(serve(app.clone(), listener, stopped));
}

/// New token, so every browser paired so far loses access.
pub fn reset_token(app: &AppHandle) {
    let view = app.state::<BrowserView>();
    let running = {
        let mut inner = view.inner.lock().unwrap();
        inner.token = write_new_token(&view.token_path);
        inner.stop.take().is_some()
    };
    if running {
        set_enabled(app, true);
    }
}

async fn serve(app: AppHandle, listener: StdListener, mut stopped: watch::Receiver<()>) {
    let listener = match listener.set_nonblocking(true).and_then(|()| tokio::net::TcpListener::from_std(listener)) {
        Ok(l) => l,
        Err(e) => {
            eprintln!("browser view: {e}");
            return;
        }
    };
    let api = Router::new()
        .route("/api/data", get(get_data).put(save_data))
        .route("/api/browsers", get(browsers))
        .route("/api/browsers/{kind}/profiles", post(new_profile))
        .route("/api/shortcut-errors", get(shortcut_errors))
        .route("/api/accounts/{id}/open", post(open_account))
        .route("/api/briefs/{id}", get(read_brief).put(write_brief).delete(delete_brief))
        .route("/api/events", get(events))
        .route_layer(middleware::from_fn_with_state(app.clone(), require_token));
    let router = api
        .fallback(get(static_file))
        .layer(middleware::from_fn(guard))
        .with_state(app);
    let shutdown = async move {
        let _ = stopped.changed().await;
    };
    if let Err(e) = axum::serve(listener, router).with_graceful_shutdown(shutdown).await {
        eprintln!("browser view: {e}");
    }
}

/// Runs on every request: only our own origin may talk to us.
async fn guard(req: Request, next: Next) -> Response {
    let allowed_host = |h: &str| h == format!("127.0.0.1:{PORT}") || h == format!("localhost:{PORT}");
    let host_ok = req.headers().get(header::HOST).and_then(|v| v.to_str().ok()).is_some_and(allowed_host);
    let origin_ok = req.headers().get(header::ORIGIN).is_none_or(|v| {
        v.to_str().ok().and_then(|o| o.strip_prefix("http://")).is_some_and(allowed_host)
    });
    if !host_ok || !origin_ok {
        return StatusCode::FORBIDDEN.into_response();
    }
    let is_api = req.uri().path().starts_with("/api/");
    let mut res = next.run(req).await;
    let headers = res.headers_mut();
    headers.insert(header::CONTENT_SECURITY_POLICY, HeaderValue::from_static(CSP));
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(header::REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    if is_api {
        headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    }
    res
}

async fn require_token(State(app): State<AppHandle>, req: Request, next: Next) -> Response {
    let expected = app.state::<BrowserView>().token();
    let given = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "));
    if given.is_some_and(|g| same_bytes(g.as_bytes(), expected.as_bytes())) {
        next.run(req).await
    } else {
        StatusCode::UNAUTHORIZED.into_response()
    }
}

/// Constant-time comparison, so response timing does not leak the token.
fn same_bytes(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0, |acc, (x, y)| acc | (x ^ y)) == 0
}

type ApiError = (StatusCode, String);

/// Runs work on the main thread, like the desktop's own commands, so changes
/// from a browser tab never race with changes from a window.
async fn on_main<T: Send + 'static>(
    app: &AppHandle,
    work: impl FnOnce(&AppHandle) -> T + Send + 'static,
) -> Result<T, ApiError> {
    let (tx, rx) = oneshot::channel();
    let handle = app.clone();
    let unavailable = |e: String| (StatusCode::SERVICE_UNAVAILABLE, e);
    app.run_on_main_thread(move || {
        let _ = tx.send(work(&handle));
    })
    .map_err(|e| unavailable(e.to_string()))?;
    rx.await.map_err(|e| unavailable(e.to_string()))
}

async fn get_data(State(app): State<AppHandle>) -> Json<Snapshot> {
    Json(app.state::<Store>().snapshot())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SaveBody {
    data: Value,
    base_revision: u64,
}

async fn save_data(State(app): State<AppHandle>, Json(body): Json<SaveBody>) -> Result<Json<u64>, ApiError> {
    let saved = on_main(&app, move |app| {
        let revision = app.state::<Store>().save(body.data, body.base_revision)?;
        actions::data_changed(app, revision);
        Ok::<_, String>(revision)
    })
    .await?;
    match saved {
        Ok(revision) => Ok(Json(revision)),
        Err(e) if e == "conflict" => Err((StatusCode::CONFLICT, e)),
        Err(e) => Err((StatusCode::INTERNAL_SERVER_ERROR, e)),
    }
}

async fn browsers() -> Result<Json<Vec<platform::BrowserInfo>>, ApiError> {
    tauri::async_runtime::spawn_blocking(platform::detect_browsers)
        .await
        .map(Json)
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))
}

async fn new_profile(Path(kind): Path<String>) -> Result<Json<platform::Profile>, ApiError> {
    tauri::async_runtime::spawn_blocking(move || platform::new_profile(&kind))
        .await
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?
        .map(Json)
        .map_err(|e| (StatusCode::BAD_REQUEST, e))
}

async fn shortcut_errors(State(app): State<AppHandle>) -> Json<Vec<settings::ShortcutError>> {
    Json(settings::shortcut_errors(&app))
}

async fn open_account(State(app): State<AppHandle>, Path(id): Path<String>) -> Result<StatusCode, ApiError> {
    on_main(&app, move |app| actions::open_account(app, &id))
        .await?
        .map(|()| StatusCode::NO_CONTENT)
        .map_err(|e| (StatusCode::BAD_REQUEST, e))
}

async fn read_brief(State(app): State<AppHandle>, Path(id): Path<String>) -> Result<Json<String>, ApiError> {
    app.state::<Briefs>().read(&id).map(Json).map_err(|e| (StatusCode::BAD_REQUEST, e))
}

#[derive(Deserialize)]
struct BriefBody {
    text: String,
}

async fn write_brief(
    State(app): State<AppHandle>,
    Path(id): Path<String>,
    Json(body): Json<BriefBody>,
) -> Result<StatusCode, ApiError> {
    on_main(&app, move |app| app.state::<Briefs>().write(app, &id, &body.text))
        .await?
        .map(|()| StatusCode::NO_CONTENT)
        .map_err(|e| (StatusCode::BAD_REQUEST, e))
}

async fn delete_brief(State(app): State<AppHandle>, Path(id): Path<String>) -> Result<StatusCode, ApiError> {
    on_main(&app, move |app| app.state::<Briefs>().delete(app, &id))
        .await?
        .map(|()| StatusCode::NO_CONTENT)
        .map_err(|e| (StatusCode::BAD_REQUEST, e))
}

async fn events(State(app): State<AppHandle>) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, StatusCode> {
    let view = app.state::<BrowserView>();
    let mut stopped = view.stop_signal().ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    let rx = view.events.subscribe();
    let stream = futures_util::stream::unfold(rx, |mut rx| async move {
        let event = match rx.recv().await {
            Ok((name, payload)) => Event::default().event(name).data(payload),
            // Missed some events: a stale revision makes the tab reload.
            Err(RecvError::Lagged(_)) => Event::default().event("data-changed").data("0"),
            Err(RecvError::Closed) => return None,
        };
        Some((Ok(event), rx))
    })
    .take_until(async move {
        let _ = stopped.changed().await;
    });
    Ok(Sse::new(stream).keep_alive(KeepAlive::default()))
}

async fn static_file(State(app): State<AppHandle>, uri: Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    if path.starts_with("api/") || path.split('/').any(|part| part == "..") {
        return StatusCode::NOT_FOUND.into_response();
    }
    let resolver = app.asset_resolver();
    let key = if path.is_empty() { "index.html" } else { path };
    // Unknown paths get the app shell, like any single-page app.
    let Some(asset) = resolver.get(key.to_string()).or_else(|| resolver.get("index.html".into())) else {
        return (StatusCode::NOT_FOUND, "Front end not built. Run pnpm build.").into_response();
    };
    // Vite fingerprints everything under assets/, so those never change.
    let cache = if key.starts_with("assets/") { "public, max-age=31536000, immutable" } else { "no-cache" };
    let mut res = asset.bytes.into_response();
    let headers = res.headers_mut();
    if let Ok(mime) = HeaderValue::from_str(&asset.mime_type) {
        headers.insert(header::CONTENT_TYPE, mime);
    }
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
    res
}

#[cfg(test)]
mod tests {
    use super::same_bytes;

    #[test]
    fn compares_tokens() {
        assert!(same_bytes(b"abc", b"abc"));
        assert!(!same_bytes(b"abc", b"abd"));
        assert!(!same_bytes(b"abc", b"abcd"));
    }
}
