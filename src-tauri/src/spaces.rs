//! Private spaces: a browser data folder per account, kept in Hopper's own
//! local data folder. Each holds one login and never shows up in the user's
//! browser profile list.

use std::fs;
use std::path::{Path, PathBuf};

use crate::store::{AccountView, DataView};

pub struct Spaces(PathBuf);

impl Spaces {
    pub fn new(root: PathBuf) -> Self {
        Self(root)
    }

    /// The folder for this account in its current browser. A browser cannot
    /// read another one's data, so a browser change starts a new space.
    pub fn path(&self, account: &AccountView) -> Result<PathBuf, String> {
        let safe = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        if !safe(&account.browser) || !safe(&account.id) {
            return Err("This account's private space has an invalid name.".into());
        }
        Ok(self.0.join(&account.browser).join(&account.id))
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
        let root = self.0.clone();
        std::thread::spawn(move || sweep_dir(&root));
    }
}

/// Marks a space whose account is gone. Only marked spaces are ever deleted.
const DELETED: &str = ".hopper-deleted";

fn sweep_dir(root: &Path) {
    let Ok(browsers) = fs::read_dir(root) else { return };
    for space in browsers.flatten().filter_map(|b| fs::read_dir(b.path()).ok()).flatten().flatten() {
        let dir = space.path();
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

    #[test]
    fn keeps_spaces_apart_per_browser() {
        let spaces = Spaces::new(PathBuf::from("root"));
        let path = spaces.path(&account("a1", "brave", true)).unwrap();
        assert_eq!(path, PathBuf::from("root").join("brave").join("a1"));
        assert!(spaces.path(&account("../x", "brave", true)).is_err());
        assert!(spaces.path(&account("a1", "", true)).is_err());
    }

    #[test]
    fn prunes_only_spaces_left_behind() {
        let root = std::env::temp_dir().join(format!("hopper-spaces-{}", std::process::id()));
        let spaces = Spaces::new(root.clone());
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
