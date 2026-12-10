//! Owns hopper.json. The front end sends whole documents; Rust only checks the
//! revision, writes atomically and reads the few fields it needs for the tray,
//! shortcuts and notifications.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub struct Store {
    path: PathBuf,
    inner: Mutex<Inner>,
}

struct Inner {
    data: Value,
    revision: u64,
}

#[derive(Serialize, Clone)]
pub struct Snapshot {
    pub data: Value,
    pub revision: u64,
}

impl Store {
    pub fn open(dir: PathBuf) -> Self {
        let path = dir.join("hopper.json");
        let data = fs::read_to_string(&path)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or(Value::Null);
        Store { path, inner: Mutex::new(Inner { data, revision: 1 }) }
    }

    pub fn snapshot(&self) -> Snapshot {
        let inner = self.inner.lock().unwrap();
        Snapshot { data: inner.data.clone(), revision: inner.revision }
    }

    pub fn view(&self) -> DataView {
        let inner = self.inner.lock().unwrap();
        serde_json::from_value(inner.data.clone()).unwrap_or_default()
    }

    /// Replaces the document if `base_revision` is still current.
    pub fn save(&self, data: Value, base_revision: u64) -> Result<u64, String> {
        let mut inner = self.inner.lock().unwrap();
        if inner.revision != base_revision {
            return Err("conflict".into());
        }
        self.write(&data)?;
        inner.data = data;
        inner.revision += 1;
        Ok(inner.revision)
    }

    /// Applies a change on the Rust side, e.g. stamping lastUsedAt after a launch.
    pub fn update(&self, change: impl FnOnce(&mut Value)) -> Result<u64, String> {
        let mut inner = self.inner.lock().unwrap();
        let mut data = inner.data.clone();
        change(&mut data);
        self.write(&data)?;
        inner.data = data;
        inner.revision += 1;
        Ok(inner.revision)
    }

    fn write(&self, data: &Value) -> Result<(), String> {
        let text = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
        write_atomic(&self.path, text.as_bytes())
    }
}

/// Write then rename, so a crash never leaves a half-written file.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

pub fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

// Read-only views of the fields Rust cares about. Unknown fields are ignored.

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct DataView {
    pub accounts: Vec<AccountView>,
    pub providers: Vec<ProviderView>,
    pub settings: SettingsView,
    pub ui: UiView,
}

#[derive(Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct AccountView {
    pub id: String,
    pub provider: String,
    pub label: String,
    pub tag: String,
    pub browser: String,
    pub profile_dir: String,
    pub reset_at: Option<i64>,
    pub last_used_at: Option<i64>,
    pub url_override: Option<String>,
    /// Gemini: which Google account in the profile, 0 for the first.
    pub google_account: Option<u32>,
    /// Firefox: container to open in, empty for none.
    pub container: String,
    /// Opens in its own private space instead of `profile_dir`.
    pub space: bool,
    pub created_at: i64,
}

impl AccountView {
    pub fn is_ready(&self, now: i64) -> bool {
        self.reset_at.is_none_or(|t| t <= now)
    }
}

#[derive(Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct ProviderView {
    pub id: String,
    pub name: String,
    pub url: String,
}

#[derive(Deserialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct SettingsView {
    pub shortcuts: Shortcuts,
    pub notify_on_ready: bool,
    pub play_sound: bool,
    // camelCase would give "startWithOs"; the file says "startWithOS".
    #[serde(rename = "startWithOS")]
    pub start_with_os: bool,
    pub show_next_reset_in_tray: bool,
    pub browser_view: bool,
    pub check_for_updates: bool,
    /// Installs a new version without asking, once no window is open.
    pub auto_update: bool,
    /// Lets the companion extension in private spaces report usage limits.
    pub auto_limit: bool,
}

impl Default for SettingsView {
    fn default() -> Self {
        SettingsView {
            shortcuts: Shortcuts::default(),
            notify_on_ready: true,
            play_sound: false,
            start_with_os: false,
            show_next_reset_in_tray: true,
            browser_view: false,
            check_for_updates: true,
            auto_update: true,
            auto_limit: true,
        }
    }
}

#[derive(Deserialize, Clone, PartialEq)]
#[serde(default)]
pub struct Shortcuts {
    pub hop: String,
    pub switcher: String,
    pub shuttle: String,
}

impl Default for Shortcuts {
    fn default() -> Self {
        Shortcuts { hop: "Ctrl+Alt+H".into(), switcher: "Ctrl+Shift+H".into(), shuttle: "Ctrl+Alt+Shift+C".into() }
    }
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct UiView {
    pub last_provider: String,
    pub tag_filter: Option<String>,
}

impl Default for UiView {
    fn default() -> Self {
        UiView { last_provider: "claude".into(), tag_filter: None }
    }
}

impl DataView {
    pub fn provider(&self, id: &str) -> Option<&ProviderView> {
        self.providers.iter().find(|p| p.id == id)
    }

    pub fn provider_name(&self, id: &str) -> String {
        self.provider(id).map(|p| p.name.clone()).unwrap_or_else(|| id.to_string())
    }
}
