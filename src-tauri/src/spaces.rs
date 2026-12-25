//! Private spaces: a browser data folder per account, kept in Hopper's own
//! local data folder or one the user picks. Each holds one login and never
//! shows up in the user's browser profile list.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;

use crate::store::{AccountView, DataView, write_atomic};

/// Created inside the folder the user picks, so Hopper never mixes with their files.
const FOLDER_NAME: &str = "Hopper spaces";

pub struct Spaces {
    default: PathBuf,
    /// Holds the chosen folder's path. Absent while the default is used.
    choice: PathBuf,
    root: Mutex<PathBuf>,
    moving: AtomicBool,
}

#[derive(Serialize)]
pub struct Info {
    pub folder: String,
    pub custom: bool,
    /// The chosen folder is not there, e.g. its drive is unplugged.
    pub missing: bool,
    pub bytes: u64,
}

#[derive(Serialize)]
pub struct Cleanup {
    pub freed: u64,
    /// Spaces skipped because their browser is running.
    pub open: u32,
}

impl Spaces {
    pub fn new(default: PathBuf, choice: PathBuf) -> Self {
        let chosen = fs::read_to_string(&choice).ok().map(|s| PathBuf::from(s.trim()));
        let root = chosen.filter(|p| p.is_absolute()).unwrap_or_else(|| default.clone());
        Self { default, choice, root: Mutex::new(root), moving: AtomicBool::new(false) }
    }

    pub fn root(&self) -> PathBuf {
        self.root.lock().unwrap().clone()
    }

    pub fn is_moving(&self) -> bool {
        self.moving.load(Ordering::SeqCst)
    }

    pub fn info(&self) -> Info {
        let root = self.root();
        let custom = root != self.default;
        Info {
            folder: root.to_string_lossy().into_owned(),
            custom,
            missing: custom && !root.is_dir(),
            bytes: size_of(&root),
        }
    }

    /// Deletes what the browsers can fetch or build again, in every space that is closed.
    pub fn clean(&self) -> Result<Cleanup, String> {
        if self.is_moving() {
            return Err("Hopper is moving your spaces. Try again in a moment.".into());
        }
        let mut result = Cleanup { freed: 0, open: 0 };
        for space in spaces_in(&self.root()) {
            if in_use(&space) {
                result.open += 1;
                continue;
            }
            for name in REBUILDABLE {
                let dir = space.join(name);
                let before = size_of(&dir);
                let _ = fs::remove_dir_all(&dir);
                result.freed += before.saturating_sub(size_of(&dir));
            }
        }
        Ok(result)
    }

    /// Moves every space into `folder`, or back to the default for None.
    /// The old copies are removed only after the new ones are complete.
    pub fn move_to(&self, folder: Option<&Path>) -> Result<(), String> {
        let from = self.root();
        let to = match folder {
            Some(f) if f.file_name().is_some_and(|n| n == FOLDER_NAME) => f.to_path_buf(),
            Some(f) => f.join(FOLDER_NAME),
            None => self.default.clone(),
        };
        if to == from {
            return Ok(());
        }
        if to.starts_with(&from) || from.starts_with(&to) {
            return Err("Choose a folder outside the current one.".into());
        }
        let app_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf));
        if app_dir.is_some_and(|dir| to.starts_with(dir)) {
            return Err("Choose a folder outside Hopper's own, which updates and uninstalls change.".into());
        }
        if self.moving.swap(true, Ordering::SeqCst) {
            return Err("Hopper is already moving your spaces.".into());
        }
        let result = self.relocate(&from, &to);
        self.moving.store(false, Ordering::SeqCst);
        result
    }

    fn relocate(&self, from: &Path, to: &Path) -> Result<(), String> {
        let failed = |e: String| format!("Could not move your spaces: {e}");
        if from.is_dir() {
            if spaces_in(from).iter().any(|s| in_use(s)) {
                return Err("Close the browser windows Hopper opened, then try again.".into());
            }
            // Marks the folder while copying, so a move cut short can be cleared and tried again.
            let unfinished = to.join(UNFINISHED);
            if unfinished.exists() {
                fs::remove_dir_all(to).map_err(|e| failed(format!("{}: {e}", to.display())))?;
            }
            if has_files(to) {
                return Err(format!("{} already has files in it. Choose another folder.", to.display()));
            }
            let copied = fs::create_dir_all(to)
                .and_then(|()| fs::write(&unfinished, ""))
                .map_err(|e| format!("{}: {e}", to.display()))
                .and_then(|()| copy_tree(from, to))
                .and_then(|()| fs::remove_file(&unfinished).map_err(|e| format!("{}: {e}", unfinished.display())));
            if let Err(e) = copied {
                let _ = fs::remove_dir_all(to);
                return Err(failed(e));
            }
        } else {
            fs::create_dir_all(to).map_err(|e| failed(format!("{}: {e}", to.display())))?;
        }
        if to == self.default {
            let _ = fs::remove_file(&self.choice);
        } else {
            write_atomic(&self.choice, to.to_string_lossy().as_bytes())?;
        }
        *self.root.lock().unwrap() = to.to_path_buf();
        let _ = fs::remove_dir_all(from);
        Ok(())
    }

    /// The folder for this account in its current browser. A browser cannot
    /// read another one's data, so a browser change starts a new space.
    pub fn path(&self, account: &AccountView) -> Result<PathBuf, String> {
        let safe = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        if !safe(&account.browser) || !safe(&account.id) {
            return Err("This account's private space has an invalid name.".into());
        }
        if self.is_moving() {
            return Err("Hopper is moving your spaces. Try again in a moment.".into());
        }
        let root = self.root();
        // Better to stop than to start an empty space, which would look signed out.
        if root != self.default && !root.is_dir() {
            return Err(format!("Your spaces folder {} is not there. Connect its drive, or change it in Settings.", root.display()));
        }
        Ok(root.join(&account.browser).join(&account.id))
    }

    /// Deletes the spaces a save left behind: accounts that were removed,
    /// moved to another browser, or switched to a browser profile.
    pub fn prune(&self, before: &DataView, after: &DataView) {
        let stale = before
            .accounts
            .iter()
            .filter(|a| a.space)
            .filter(|a| !after.accounts.iter().any(|b| b.id == a.id && b.space && b.browser == a.browser))
            .filter_map(|a| self.path(a).ok());
        let mut marked = false;
        for dir in stale.filter(|d| d.is_dir()) {
            marked |= fs::write(dir.join(DELETED), "").is_ok();
        }
        if marked {
            self.sweep();
        }
    }

    /// Removes every space marked as deleted. Windows keeps the files of a
    /// space that is still open in its browser, so those stay marked and go
    /// on a later sweep, such as the next start.
    pub fn sweep(&self) {
        let root = self.root();
        std::thread::spawn(move || sweep_dir(&root));
    }
}

/// Marks a space whose account is gone. Only marked spaces are ever deleted.
const DELETED: &str = ".hopper-deleted";

/// What a browser downloads or caches again when it needs it. Logins and site
/// data are in none of these.
const REBUILDABLE: &[&str] = &[
    // Brave's new tab wallpapers.
    "aoojcmojmmcbpfgoecoadbdpnagfchel",
    "screen_ai",
    "OnDeviceHeadSuggestModel",
    "OptGuideOnDeviceModel",
    "OptimizationGuidePredictionModels",
    "optimization_guide_model_store",
    "BrowserMetrics",
    "component_crx_cache",
    "extensions_crx_cache",
    "GPUPersistentCache",
    "GrShaderCache",
    "ShaderCache",
    "GraphiteDawnCache",
    "Crashpad",
    "Default/Cache",
    "Default/Code Cache",
    "Default/GPUCache",
    "Default/DawnGraphiteCache",
    "Default/DawnWebGPUCache",
    // Firefox.
    "cache2",
    "startupCache",
    "shader-cache",
];

const UNFINISHED: &str = ".hopper-unfinished-move";

/// The lock files Chromium and Firefox hold while they run.
const LOCKS: &[&str] = &["lockfile", "parent.lock"];

/// Windows refuses to delete a lock a running browser holds. A leftover one goes.
fn in_use(space: &Path) -> bool {
    LOCKS.iter().any(|name| {
        let lock = space.join(name);
        lock.exists() && fs::remove_file(lock).is_err()
    })
}

/// Every space folder, one level below each browser's folder.
fn spaces_in(root: &Path) -> Vec<PathBuf> {
    let Ok(browsers) = fs::read_dir(root) else { return Vec::new() };
    browsers
        .flatten()
        .filter_map(|b| fs::read_dir(b.path()).ok())
        .flatten()
        .flatten()
        .map(|space| space.path())
        .filter(|path| path.is_dir())
        .collect()
}

fn size_of(dir: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(dir) else { return 0 };
    entries
        .flatten()
        .map(|entry| match entry.metadata() {
            Ok(meta) if meta.is_dir() => size_of(&entry.path()),
            Ok(meta) => meta.len(),
            Err(_) => 0,
        })
        .sum()
}

/// Empty folders do not count: a watched folder can leave some behind.
fn has_files(dir: &Path) -> bool {
    let Ok(entries) = fs::read_dir(dir) else { return false };
    entries.flatten().any(|entry| {
        let path = entry.path();
        !path.is_dir() || has_files(&path)
    })
}

/// Copies a folder. An error names the file it stopped at.
fn copy_tree(from: &Path, to: &Path) -> Result<(), String> {
    let at = |path: &Path, e: io::Error| format!("{}: {e}", path.display());
    fs::create_dir_all(to).map_err(|e| at(to, e))?;
    for entry in fs::read_dir(from).map_err(|e| at(from, e))? {
        let entry = entry.map_err(|e| at(from, e))?;
        let (source, target) = (entry.path(), to.join(entry.file_name()));
        if entry.file_type().map_err(|e| at(&source, e))?.is_dir() {
            copy_tree(&source, &target)?;
        } else {
            fs::copy(&source, &target).map_err(|e| at(&source, e))?;
        }
    }
    Ok(())
}

fn sweep_dir(root: &Path) {
    for dir in spaces_in(root) {
        if !dir.join(DELETED).exists() {
            continue;
        }
        if fs::remove_dir_all(&dir).is_err() && dir.exists() {
            let _ = fs::write(dir.join(DELETED), "");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn account(id: &str, browser: &str, space: bool) -> AccountView {
        AccountView { id: id.into(), browser: browser.into(), space, ..Default::default() }
    }

    fn spaces_at(root: &Path) -> Spaces {
        Spaces::new(root.to_path_buf(), root.with_extension("choice"))
    }

    fn scratch(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("hopper-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    fn put(file: PathBuf) {
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, "data").unwrap();
    }

    #[test]
    fn cleaning_keeps_logins() {
        let root = scratch("clean");
        let space = root.join("brave").join("a1");
        put(space.join("Default").join("Network").join("Cookies"));
        put(space.join("Default").join("Cache").join("page"));
        put(space.join("screen_ai").join("model"));
        let result = spaces_at(&root).clean().unwrap();
        assert_eq!((result.freed, result.open), (8, 0));
        assert!(space.join("Default").join("Network").join("Cookies").exists());
        assert!(!space.join("screen_ai").exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn moves_spaces_and_back() {
        let base = scratch("move");
        let (default, picked) = (base.join("spaces"), base.join("picked"));
        put(default.join("brave").join("a1").join("Local State"));
        let spaces = spaces_at(&default);
        spaces.move_to(Some(&picked)).unwrap();
        let moved = picked.join(FOLDER_NAME);
        assert!(moved.join("brave").join("a1").join("Local State").exists());
        assert!(!default.exists());
        // Remembered for the next start.
        assert_eq!(spaces_at(&default).root(), moved);
        spaces.move_to(None).unwrap();
        assert_eq!(spaces.root(), default);
        assert!(default.join("brave").join("a1").join("Local State").exists());
        assert!(!moved.exists());
        fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn never_moves_over_other_files() {
        let base = scratch("taken");
        let default = base.join("spaces");
        put(default.join("brave").join("a1").join("Local State"));
        put(base.join("picked").join(FOLDER_NAME).join("notes.txt"));
        let spaces = spaces_at(&default);
        assert!(spaces.move_to(Some(&base.join("picked"))).is_err());
        assert_eq!(spaces.root(), default);
        assert!(default.join("brave").join("a1").join("Local State").exists());
        fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn redoes_a_move_that_was_cut_short() {
        let base = scratch("resume");
        let default = base.join("spaces");
        put(default.join("brave").join("a1").join("Local State"));
        let half = base.join("picked").join(FOLDER_NAME);
        put(half.join(UNFINISHED));
        put(half.join("brave").join("a1").join("stale"));
        spaces_at(&default).move_to(Some(&base.join("picked"))).unwrap();
        assert!(half.join("brave").join("a1").join("Local State").exists());
        assert!(!half.join("brave").join("a1").join("stale").exists());
        assert!(!half.join(UNFINISHED).exists());
        fs::remove_dir_all(base).unwrap();
    }

    #[test]
    fn keeps_spaces_apart_per_browser() {
        let spaces = spaces_at(Path::new("root"));
        let path = spaces.path(&account("a1", "brave", true)).unwrap();
        assert_eq!(path, PathBuf::from("root").join("brave").join("a1"));
        assert!(spaces.path(&account("../x", "brave", true)).is_err());
        assert!(spaces.path(&account("a1", "", true)).is_err());
    }

    #[test]
    fn prunes_only_spaces_left_behind() {
        let root = std::env::temp_dir().join(format!("hopper-spaces-{}", std::process::id()));
        let spaces = spaces_at(&root);
        let kept = account("kept", "brave", true);
        let removed = account("removed", "brave", true);
        let moved = account("moved", "brave", true);
        for a in [&kept, &removed, &moved] {
            fs::create_dir_all(spaces.path(a).unwrap()).unwrap();
        }
        // Not in the data at all, e.g. after a reset: never deleted unmarked.
        let orphan = root.join("brave").join("orphan");
        fs::create_dir_all(&orphan).unwrap();
        let before = DataView { accounts: vec![kept.clone(), removed, moved], ..Default::default() };
        let after = DataView { accounts: vec![kept, account("moved", "edge", true)], ..Default::default() };
        spaces.prune(&before, &after);

        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        while root.join("brave").join("removed").exists() || root.join("brave").join("moved").exists() {
            assert!(std::time::Instant::now() < deadline, "stale spaces were not removed");
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        assert!(root.join("brave").join("kept").exists());
        assert!(orphan.exists());
        fs::remove_dir_all(root).unwrap();
    }
}
