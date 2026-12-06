//! The only place with OS-specific code: finding browsers, reading their
//! profiles and launching them.

mod chromium;
mod firefox;
#[cfg(target_os = "linux")]
mod linux;
#[cfg(windows)]
mod windows;

use std::ffi::OsString;
use std::fs;
use std::path::PathBuf;
use std::process::{Command, Stdio};

use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserInfo {
    pub kind: &'static str,
    pub name: &'static str,
    pub installed: bool,
    /// False for a browser family without a launch adapter.
    pub supported: bool,
    pub profiles: Vec<Profile>,
}

#[derive(Serialize)]
pub struct Profile {
    /// What an account stores: a Chromium profile folder, or a Firefox profile path.
    pub dir: String,
    pub name: String,
}

/// Per-OS locations of one browser's executable. Each OS reads only its own fields.
#[allow(dead_code)]
pub struct ExeSpec {
    /// Windows: App Paths registry key name, e.g. "brave.exe".
    pub app_paths_key: &'static str,
    /// Windows: candidates relative to Program Files, Program Files (x86) and LocalAppData.
    pub windows_rel: &'static [&'static str],
    /// Linux: binary names looked up on PATH. Snap installs show up here too.
    pub linux_bins: &'static [&'static str],
    /// Linux: Flatpak app id.
    pub flatpak_id: &'static str,
}

/// Per-OS locations of one browser's user data folder.
#[allow(dead_code)]
pub struct DataDirSpec {
    /// Windows: an environment variable and the path below it.
    pub windows: (&'static str, &'static str),
    /// Linux: path below the config dir ($XDG_CONFIG_HOME), or "".
    pub linux_config: &'static str,
    /// Linux: path below the home dir, or "". Tried after `linux_config`.
    pub linux_home: &'static str,
}

/// An installed browser. On Linux the data folder depends on how it was
/// packaged (native, Flatpak or Snap), so both are found together.
pub struct Install {
    pub exe: PathBuf,
    pub data_dir: Option<PathBuf>,
}

pub fn detect_browsers() -> Vec<BrowserInfo> {
    let mut list: Vec<BrowserInfo> = chromium::BROWSERS
        .iter()
        .map(|b| {
            let install = find_install(&b.exe, &b.data_dir);
            let profiles = install
                .as_ref()
                .and_then(|i| i.data_dir.as_deref())
                .map(chromium::read_profiles)
                .unwrap_or_default();
            BrowserInfo { kind: b.kind, name: b.name, installed: install.is_some(), supported: true, profiles }
        })
        .collect();

    let install = find_install(&firefox::EXE, &firefox::DATA_DIR);
    let profiles = install
        .as_ref()
        .and_then(|i| i.data_dir.as_deref())
        .map(firefox::read_profiles)
        .unwrap_or_default();
    list.push(BrowserInfo {
        kind: "firefox",
        name: "Firefox",
        installed: install.is_some(),
        supported: true,
        profiles: profiles.into_iter().map(|p| Profile { dir: p.dir, name: p.name }).collect(),
    });
    list
}

/// `container` only applies to Firefox; empty opens the link without one.
pub fn launch(kind: &str, profile_dir: &str, url: &str, container: &str) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https links can be opened.".into());
    }
    let mut target = OsString::from(url);
    let (install, name, mut args) = if kind == "firefox" {
        let install = find_install(&firefox::EXE, &firefox::DATA_DIR).ok_or("Firefox is not installed.")?;
        let args = firefox::profile_args(install.data_dir.as_deref(), profile_dir)?;
        if !container.trim().is_empty() {
            target = firefox::container_link(container.trim(), url)?.into();
        }
        (install, "Firefox", args)
    } else {
        let browser = chromium::BROWSERS
            .iter()
            .find(|b| b.kind == kind)
            .ok_or_else(|| format!("{kind} is not supported."))?;
        if profile_dir.is_empty() || profile_dir.contains(['/', '\\']) || profile_dir.contains("..") {
            return Err("That profile name is not valid.".into());
        }
        let install = find_install(&browser.exe, &browser.data_dir)
            .ok_or_else(|| format!("{} is not installed.", browser.name))?;
        (install, browser.name, vec![OsString::from(format!("--profile-directory={profile_dir}"))])
    };
    args.push(target);
    spawn(Command::new(&install.exe).args(args)).map_err(|e| format!("Could not start {name}: {e}"))
}

/// Makes an empty profile for one account, so each account keeps its own
/// sign-in. The browser fills it in the first time Hopper opens it.
pub fn new_profile(kind: &str) -> Result<Profile, String> {
    if kind == "firefox" {
        let install = find_install(&firefox::EXE, &firefox::DATA_DIR).ok_or("Firefox is not installed.")?;
        let root = install.data_dir.ok_or("Open Firefox once so it sets up its profiles, then try again.")?;
        let taken: Vec<String> = firefox::read_profiles(&root).into_iter().map(|p| p.name).collect();
        let name = free_name(|n| taken.iter().any(|t| t == n));
        let status = Command::new(&install.exe)
            .arg("-CreateProfile")
            .arg(&name)
            .status()
            .map_err(|e| format!("Could not start Firefox: {e}"))?;
        if !status.success() {
            return Err("Firefox could not create the profile.".into());
        }
        let dir = firefox::read_profiles(&root)
            .into_iter()
            .find(|p| p.name == name)
            .map(|p| p.dir)
            .ok_or("Firefox did not list the new profile.")?;
        return Ok(Profile { dir, name });
    }

    let browser = chromium::BROWSERS
        .iter()
        .find(|b| b.kind == kind)
        .ok_or_else(|| format!("{kind} is not supported."))?;
    let install = find_install(&browser.exe, &browser.data_dir)
        .ok_or_else(|| format!("{} is not installed.", browser.name))?;
    let data_dir = install
        .data_dir
        .ok_or_else(|| format!("Open {} once so it sets up its profiles, then try again.", browser.name))?;
    let known = chromium::read_profiles(&data_dir);
    let name = free_name(|n| data_dir.join(n).exists() || known.iter().any(|p| p.dir == n));
    // Claiming the folder now keeps two new accounts from getting the same one.
    fs::create_dir(data_dir.join(&name)).map_err(|e| format!("Could not create the {} profile: {e}", browser.name))?;
    Ok(Profile { dir: name.clone(), name })
}

fn free_name(taken: impl Fn(&str) -> bool) -> String {
    (1..).map(|n| format!("Hopper {n}")).find(|n| !taken(n)).expect("a free profile name")
}

/// Opens a link in the default browser, or a folder in the file manager.
pub fn open(target: &str) -> Result<(), String> {
    #[cfg(windows)]
    return windows::open(target);
    #[cfg(target_os = "linux")]
    return spawn(Command::new("xdg-open").arg(target)).map_err(|e| format!("Could not open {target}: {e}"));
    #[allow(unreachable_code)]
    Err(format!("Open {target} yourself."))
}

/// Why global shortcuts cannot work in this desktop session, if they cannot.
pub fn shortcut_limitation() -> Option<&'static str> {
    #[cfg(target_os = "linux")]
    return linux::shortcut_limitation();
    #[allow(unreachable_code)]
    None
}

fn find_install(exe: &ExeSpec, data: &DataDirSpec) -> Option<Install> {
    #[cfg(windows)]
    return windows::find_install(exe, data);
    #[cfg(target_os = "linux")]
    return linux::find_install(exe, data);
    #[allow(unreachable_code)]
    {
        let _ = (exe, data);
        None
    }
}

/// Starts a process detached from Hopper. Arguments go straight to the
/// process, never through a shell.
fn spawn(cmd: &mut Command) -> std::io::Result<()> {
    cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    #[cfg(windows)]
    windows::detach(cmd);
    let mut child = cmd.spawn()?;
    // Reap the launcher process so it never lingers as a zombie on Linux.
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(())
}
