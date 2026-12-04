use std::fs;
use std::path::Path;

use serde_json::Value;

use super::{DataDirSpec, ExeSpec, Profile};

pub struct ChromiumBrowser {
    pub kind: &'static str,
    pub name: &'static str,
    pub exe: ExeSpec,
    pub data_dir: DataDirSpec,
}

pub const BROWSERS: &[ChromiumBrowser] = &[
    ChromiumBrowser {
        kind: "brave",
        name: "Brave",
        exe: ExeSpec {
            app_paths_key: "brave.exe",
            windows_rel: &["BraveSoftware\\Brave-Browser\\Application\\brave.exe"],
            linux_bins: &["brave-browser", "brave", "brave-browser-stable"],
        },
        data_dir: DataDirSpec {
            windows: "BraveSoftware\\Brave-Browser\\User Data",
            linux: "BraveSoftware/Brave-Browser",
        },
    },
    ChromiumBrowser {
        kind: "edge",
        name: "Edge",
        exe: ExeSpec {
            app_paths_key: "msedge.exe",
            windows_rel: &["Microsoft\\Edge\\Application\\msedge.exe"],
            linux_bins: &["microsoft-edge", "microsoft-edge-stable"],
        },
        data_dir: DataDirSpec { windows: "Microsoft\\Edge\\User Data", linux: "microsoft-edge" },
    },
    ChromiumBrowser {
        kind: "chrome",
        name: "Chrome",
        exe: ExeSpec {
            app_paths_key: "chrome.exe",
            windows_rel: &["Google\\Chrome\\Application\\chrome.exe"],
            linux_bins: &["google-chrome", "google-chrome-stable"],
        },
        data_dir: DataDirSpec { windows: "Google\\Chrome\\User Data", linux: "google-chrome" },
    },
];

/// Reads profile folders and display names from the browser's `Local State` file.
pub fn read_profiles(user_data_dir: &Path) -> Vec<Profile> {
    let Ok(text) = fs::read_to_string(user_data_dir.join("Local State")) else {
        return Vec::new();
    };
    let Ok(json) = serde_json::from_str::<Value>(&text) else {
        return Vec::new();
    };
    let mut profiles: Vec<Profile> = json
        .pointer("/profile/info_cache")
        .and_then(Value::as_object)
        .map(|cache| {
            cache
                .iter()
                .map(|(dir, info)| Profile {
                    dir: dir.clone(),
                    name: info.get("name").and_then(Value::as_str).unwrap_or(dir).to_string(),
                })
                .collect()
        })
        .unwrap_or_default();
    profiles.sort_by_key(|p| sort_key(&p.dir));
    profiles
}

/// "Default" first, then "Profile N" in numeric order, then anything else.
fn sort_key(dir: &str) -> (u8, u32, String) {
    if dir == "Default" {
        return (0, 0, String::new());
    }
    match dir.strip_prefix("Profile ").and_then(|n| n.parse().ok()) {
        Some(n) => (1, n, String::new()),
        None => (2, 0, dir.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_and_sorts_profiles() {
        let dir = std::env::temp_dir().join(format!("hopper-test-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(
            dir.join("Local State"),
            r#"{"profile":{"info_cache":{
                "Profile 10":{"name":"Ten"},
                "Profile 2":{"name":"Coursework"},
                "Default":{"name":"Personal"}
            }}}"#,
        )
        .unwrap();
        let names: Vec<_> = read_profiles(&dir).into_iter().map(|p| p.name).collect();
        assert_eq!(names, ["Personal", "Coursework", "Ten"]);
        fs::remove_dir_all(dir).unwrap();
    }
}
