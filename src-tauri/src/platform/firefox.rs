//! Firefox adapter. Profiles come from `profiles.ini`; profiles made with the
//! newer in-browser profile switcher are not always listed there, so profile
//! folders are scanned as well.

use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

use super::{DataDirSpec, ExeSpec};

pub const EXE: ExeSpec = ExeSpec {
    app_paths_key: "firefox.exe",
    windows_rel: &["Mozilla Firefox\\firefox.exe"],
    linux_bins: &["firefox", "firefox-esr"],
    flatpak_id: "org.mozilla.firefox",
};

pub const DATA_DIR: DataDirSpec = DataDirSpec {
    windows: ("APPDATA", "Mozilla\\Firefox"),
    // Newer Firefox follows XDG; older installs keep ~/.mozilla.
    linux_config: "mozilla/firefox",
    linux_home: ".mozilla/firefox",
};

pub struct FirefoxProfile {
    /// The `Path` value from profiles.ini, e.g. "Profiles/abcd1234.default-release".
    pub dir: String,
    pub name: String,
    path: PathBuf,
    /// Listed in profiles.ini, so it can be opened by name.
    listed: bool,
}

pub fn read_profiles(root: &Path) -> Vec<FirefoxProfile> {
    let text = fs::read_to_string(root.join("profiles.ini")).unwrap_or_default();
    let mut profiles = parse_ini(&text, root);

    let mut extra: Vec<FirefoxProfile> = fs::read_dir(root.join("Profiles"))
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().join("prefs.js").is_file())
        .filter_map(|entry| {
            let folder = entry.file_name().into_string().ok()?;
            let dir = format!("Profiles/{folder}");
            let known = profiles.iter().any(|p| p.dir == dir || p.path == entry.path());
            // Folders are named "<salt>.<name>".
            let name = folder.split_once('.').map_or(folder.as_str(), |(_, n)| n).to_string();
            (!known).then(|| FirefoxProfile { dir, name, path: entry.path(), listed: false })
        })
        .collect();
    extra.sort_by(|a, b| a.name.cmp(&b.name));
    profiles.append(&mut extra);
    profiles
}

fn parse_ini(text: &str, root: &Path) -> Vec<FirefoxProfile> {
    let mut profiles = Vec::new();
    let mut current: Option<(String, String, bool)> = None;
    let mut finish = |entry: Option<(String, String, bool)>| {
        if let Some((name, dir, relative)) = entry.filter(|(name, dir, _)| !name.is_empty() && !dir.is_empty()) {
            let path = if relative { root.join(&dir) } else { PathBuf::from(&dir) };
            profiles.push(FirefoxProfile { dir, name, path, listed: true });
        }
    };
    for line in text.lines().map(str::trim) {
        if let Some(section) = line.strip_prefix('[').and_then(|l| l.strip_suffix(']')) {
            finish(current.take());
            if section.starts_with("Profile") {
                current = Some((String::new(), String::new(), true));
            }
        } else if let (Some((name, dir, relative)), Some((key, value))) = (current.as_mut(), line.split_once('=')) {
            match key {
                "Name" => *name = value.to_string(),
                "Path" => *dir = value.to_string(),
                "IsRelative" => *relative = value != "0",
                _ => {}
            }
        }
    }
    finish(current);
    profiles
}

/// Arguments that select the profile. Only profiles found on disk are
/// accepted, so a stored value can never smuggle in other arguments.
pub fn profile_args(root: Option<&Path>, dir: &str) -> Result<Vec<OsString>, String> {
    let profile = root
        .map(read_profiles)
        .unwrap_or_default()
        .into_iter()
        .find(|p| p.dir == dir)
        .ok_or("That Firefox profile was not found. Rescan profiles and pick it again.")?;
    // Opening by name lets Firefox hand the link to that profile if it is
    // already running. Unlisted profiles can only be opened by path.
    Ok(if profile.listed {
        vec!["-P".into(), profile.name.into()]
    } else {
        vec!["--profile".into(), profile.path.into()]
    })
}

/// A link for the "Open external links in a container" add-on, which opens
/// `url` in the named container, making it on first use.
pub fn container_link(name: &str, url: &str) -> Result<String, String> {
    if name.chars().count() > 40 || name.chars().any(char::is_control) {
        return Err("That container name is not valid.".into());
    }
    Ok(format!("ext+container:name={}&url={}", encode(name), encode(url)))
}

/// Settings for a private space, applied by Firefox on each start: open just
/// the account's page, never the windows from last time.
const SPACE_PREFS: &str = r#"user_pref("browser.startup.page", 0);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.aboutwelcome.enabled", false);
"#;

pub fn prepare_space(profile_dir: &Path) -> Result<(), String> {
    fs::write(profile_dir.join("user.js"), SPACE_PREFS).map_err(|e| format!("Could not set up the private space: {e}"))
}

/// Percent-encodes everything but unreserved characters, for a query value.
fn encode(text: &str) -> String {
    text.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_container_links() {
        assert_eq!(
            container_link("Study & Work", "https://claude.ai/new?a=1").unwrap(),
            "ext+container:name=Study%20%26%20Work&url=https%3A%2F%2Fclaude.ai%2Fnew%3Fa%3D1"
        );
        assert!(container_link("bad
name", "https://claude.ai/").is_err());
    }

    #[test]
    fn reads_ini_and_unlisted_folders() {
        let root = std::env::temp_dir().join(format!("hopper-ff-{}", std::process::id()));
        for folder in ["a1.default-release", "b2.Work", "c3.stray"] {
            fs::create_dir_all(root.join("Profiles").join(folder)).unwrap();
        }
        // Only folders with prefs.js are real profiles.
        fs::write(root.join("Profiles/b2.Work/prefs.js"), "").unwrap();
        fs::write(
            root.join("profiles.ini"),
            "[General]\nVersion=2\n\n[Profile0]\nName=default-release\nIsRelative=1\nPath=Profiles/a1.default-release\n\n\
             [Install123]\nDefault=Profiles/a1.default-release\n",
        )
        .unwrap();

        let profiles = read_profiles(&root);
        let summary: Vec<_> = profiles.iter().map(|p| (p.name.as_str(), p.listed)).collect();
        assert_eq!(summary, [("default-release", true), ("Work", false)]);

        let args = profile_args(Some(&root), "Profiles/a1.default-release").unwrap();
        assert_eq!(args, [OsString::from("-P"), OsString::from("default-release")]);
        assert!(profile_args(Some(&root), "--headless").is_err());
        fs::remove_dir_all(root).unwrap();
    }
}
