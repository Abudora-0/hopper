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
use std::path::{Path, PathBuf};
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

/// Where an account's login lives.
#[derive(Clone, Copy)]
pub enum Place<'a> {
    /// One of the user's own browser profiles.
    Profile(&'a str),
    /// A private space: a data folder Hopper keeps for this account alone.
    Space(&'a Path),
}

/// How a private space's window opens. The user's own profiles open as they always do.
#[derive(Clone, Copy)]
pub enum SpaceWindow {
    /// The browser as usual, filling the screen.
    Full,
    /// Only the page, with no tabs or address bar, at this spot.
    SignIn { x: i32, y: i32 },
}

pub const SIGN_IN_SIZE: (u32, u32) = (520, 760);

/// `container` only applies to Firefox profiles; empty opens the link without one.
/// `extension` is a folder loaded into a Chromium private space.
pub fn launch(
    kind: &str,
    place: Place,
    url: &str,
    container: &str,
    extension: Option<&Path>,
    window: SpaceWindow,
) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("Only https links can be opened.".into());
    }
    if let Place::Space(dir) = place {
        fs::create_dir_all(dir).map_err(|e| format!("Could not create the private space: {e}"))?;
    }
    let mut target = OsString::from(url);
    let (install, name, mut args) = if kind == "firefox" {
        let install = find_install(&firefox::EXE, &firefox::DATA_DIR).ok_or("Firefox is not installed.")?;
        let args = match place {
            Place::Profile(dir) => {
                if !container.trim().is_empty() {
                    target = firefox::container_link(container.trim(), url)?.into();
                }
                firefox::profile_args(install.data_dir.as_deref(), dir)?
            }
            // Firefox hands the link to the instance already running this profile.
            Place::Space(dir) => {
                firefox::prepare_space(dir)?;
                vec!["--profile".into(), dir.into()]
            }
        };
        (install, "Firefox", args)
    } else {
        let browser = chromium::BROWSERS
            .iter()
            .find(|b| b.kind == kind)
            .ok_or_else(|| format!("{kind} is not supported."))?;
        let install = find_install(&browser.exe, &browser.data_dir)
            .ok_or_else(|| format!("{} is not installed.", browser.name))?;
        let args = match place {
            Place::Profile(dir) => {
                if dir.is_empty() || dir.contains(['/', '\\']) || dir.contains("..") {
                    return Err("That profile name is not valid.".into());
                }
                vec![OsString::from(format!("--profile-directory={dir}"))]
            }
            Place::Space(dir) => {
                chromium::forget_session(dir);
                let mut data_dir = OsString::from("--user-data-dir=");
                data_dir.push(dir);
                let mut args = vec![
                    data_dir,
                    "--no-first-run".into(),
                    "--no-default-browser-check".into(),
                    "--hide-crash-restore-bubble".into(),
                ];
                if let Some(ext) = extension {
                    let mut load = OsString::from("--load-extension=");
                    load.push(ext);
                    args.push(load);
                }
                match window {
                    SpaceWindow::Full => args.push("--start-maximized".into()),
                    SpaceWindow::SignIn { x, y } => {
                        let (width, height) = SIGN_IN_SIZE;
                        args.push(format!("--window-size={width},{height}").into());
                        args.push(format!("--window-position={x},{y}").into());
                        target = format!("--app={url}").into();
                    }
                }
                args
            }
        };
        (install, browser.name, args)
    };
    args.push(target);
    spawn(Command::new(&install.exe).args(args)).map_err(|e| format!("Could not start {name}: {e}"))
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
