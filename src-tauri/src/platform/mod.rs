//! The only place with OS-specific code: finding browsers, reading their
//! profiles and launching them.

mod chromium;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(windows)]
mod windows;

use std::path::PathBuf;
use std::process::{Command, Stdio};

use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserInfo {
    pub kind: &'static str,
    pub name: &'static str,
    pub installed: bool,
    /// False while a browser family has no adapter yet (Firefox until Phase 2).
    pub supported: bool,
    pub profiles: Vec<Profile>,
}

#[derive(Serialize)]
pub struct Profile {
    pub dir: String,
    pub name: String,
}

pub fn detect_browsers() -> Vec<BrowserInfo> {
    let mut list: Vec<BrowserInfo> = chromium::BROWSERS
        .iter()
        .map(|b| {
            let exe = find_exe(&b.exe);
            let profiles = user_data_dir(&b.data_dir).map(|d| chromium::read_profiles(&d)).unwrap_or_default();
            BrowserInfo { kind: b.kind, name: b.name, installed: exe.is_some(), supported: true, profiles }
        })
        .collect();
    list.push(BrowserInfo {
        kind: "firefox",
        name: "Firefox",
        installed: find_exe(&FIREFOX_EXE).is_some(),
        supported: false,
        profiles: Vec::new(),
    });
    list
}

pub fn launch(kind: &str, profile_dir: &str, url: &str) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https links can be opened.".into());
    }
    let browser = chromium::BROWSERS
        .iter()
        .find(|b| b.kind == kind)
        .ok_or_else(|| format!("{kind} is not supported yet."))?;
    if profile_dir.is_empty() || profile_dir.contains(['/', '\\']) || profile_dir.contains("..") {
        return Err("That profile name is not valid.".into());
    }
    let exe = find_exe(&browser.exe).ok_or_else(|| format!("{} is not installed.", browser.name))?;

    let mut cmd = Command::new(exe);
    // Arguments go straight to the process, never through a shell.
    cmd.arg(format!("--profile-directory={profile_dir}"))
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("Could not start {}: {e}", browser.name))?;
    // Reap the launcher process so it never lingers as a zombie on Linux.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}

/// Per-OS locations of one browser's executable. Each OS reads only its own fields.
#[allow(dead_code)]
pub struct ExeSpec {
    /// Windows: App Paths registry key name, e.g. "brave.exe".
    pub app_paths_key: &'static str,
    /// Windows: candidates relative to Program Files, Program Files (x86) and LocalAppData.
    pub windows_rel: &'static [&'static str],
    /// Linux: binary names looked up on PATH.
    pub linux_bins: &'static [&'static str],
}

/// Per-OS locations of one browser's user data folder.
#[allow(dead_code)]
pub struct DataDirSpec {
    /// Relative to %LOCALAPPDATA%.
    pub windows: &'static str,
    /// Relative to $XDG_CONFIG_HOME (or ~/.config).
    pub linux: &'static str,
}

const FIREFOX_EXE: ExeSpec = ExeSpec {
    app_paths_key: "firefox.exe",
    windows_rel: &["Mozilla Firefox\\firefox.exe"],
    linux_bins: &["firefox"],
};

fn find_exe(spec: &ExeSpec) -> Option<PathBuf> {
    #[cfg(windows)]
    return windows::find_exe(spec);
    #[cfg(target_os = "linux")]
    return linux::find_exe(spec);
    #[allow(unreachable_code)]
    None
}

fn user_data_dir(spec: &DataDirSpec) -> Option<PathBuf> {
    #[cfg(windows)]
    let dir = std::env::var_os("LOCALAPPDATA").map(|base| PathBuf::from(base).join(spec.windows));
    #[cfg(target_os = "linux")]
    let dir = linux::config_dir().map(|base| base.join(spec.linux));
    #[cfg(not(any(windows, target_os = "linux")))]
    let dir: Option<PathBuf> = None;
    dir.filter(|d| d.is_dir())
}

fn detach(cmd: &mut Command) {
    #[cfg(windows)]
    windows::detach(cmd);
    #[cfg(not(windows))]
    let _ = cmd;
}
