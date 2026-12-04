use std::env;
use std::path::{Path, PathBuf};

use super::{DataDirSpec, ExeSpec, Install};

/// Flatpak and Snap keep each app's data in its own folder, so where the
/// profiles live depends on how the browser was installed.
enum Packaging {
    Native,
    Flatpak(&'static str),
    Snap(String),
}

pub fn find_install(exe: &ExeSpec, data: &DataDirSpec) -> Option<Install> {
    let (exe_path, packaging) = find_exe(exe)?;
    let home = PathBuf::from(env::var_os("HOME")?);
    let snap_roots = |name: &str| {
        let base = home.join("snap").join(name);
        [base.join("current"), base.join("common")].map(|h| (h.join(".config"), h))
    };
    // (config dir, home dir) pairs as the browser sees them, most likely first.
    let roots: Vec<(PathBuf, PathBuf)> = match &packaging {
        Packaging::Native => {
            let config = env::var_os("XDG_CONFIG_HOME").map_or_else(|| home.join(".config"), PathBuf::from);
            // Some distros ship a native-looking wrapper that runs the snap.
            let mut roots = vec![(config, home.clone())];
            roots.extend(exe.linux_bins.iter().flat_map(|bin| snap_roots(bin)));
            roots
        }
        Packaging::Flatpak(id) => {
            let base = home.join(".var/app").join(id);
            vec![(base.join("config"), base)]
        }
        Packaging::Snap(name) => snap_roots(name).to_vec(),
    };
    let data_dir = roots
        .iter()
        .flat_map(|(config, home)| [sub(config, data.linux_config), sub(home, data.linux_home)])
        .flatten()
        .find(|d| d.is_dir());
    Some(Install { exe: exe_path, data_dir })
}

fn sub(base: &Path, rel: &str) -> Option<PathBuf> {
    (!rel.is_empty()).then(|| base.join(rel))
}

fn find_exe(spec: &ExeSpec) -> Option<(PathBuf, Packaging)> {
    let on_path = env::var_os("PATH").and_then(|path| {
        env::split_paths(&path)
            .flat_map(|dir| spec.linux_bins.iter().map(move |bin| dir.join(bin)))
            .find(|p| p.is_file())
    });
    if let Some(path) = on_path {
        let packaging = match path.strip_prefix("/snap/bin") {
            Ok(name) => Packaging::Snap(name.to_string_lossy().into_owned()),
            Err(_) => Packaging::Native,
        };
        return Some((path, packaging));
    }
    if spec.flatpak_id.is_empty() {
        return None;
    }
    // Flatpak exports a launcher script per app, per user or system wide.
    let user = env::var_os("HOME").map(|h| PathBuf::from(h).join(".local/share/flatpak/exports/bin"));
    user.into_iter()
        .chain([PathBuf::from("/var/lib/flatpak/exports/bin")])
        .map(|dir| dir.join(spec.flatpak_id))
        .find(|p| p.is_file())
        .map(|p| (p, Packaging::Flatpak(spec.flatpak_id)))
}

/// Tauri's global shortcuts rely on X11, so they never fire under Wayland.
pub fn shortcut_limitation() -> Option<&'static str> {
    let wayland = env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "wayland") || env::var_os("WAYLAND_DISPLAY").is_some();
    wayland.then_some("Global shortcuts do not work in Wayland sessions. Use the tray menu or the main window instead.")
}
