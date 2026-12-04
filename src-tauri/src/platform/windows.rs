use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use winreg::RegKey;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

use super::ExeSpec;

const DETACHED_PROCESS: u32 = 0x0000_0008;
const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;

pub fn find_exe(spec: &ExeSpec) -> Option<PathBuf> {
    from_app_paths(spec.app_paths_key).or_else(|| {
        ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"]
            .iter()
            .filter_map(std::env::var_os)
            .flat_map(|base| spec.windows_rel.iter().map(move |rel| Path::new(&base).join(rel)))
            .find(|p| p.is_file())
    })
}

/// Installers register their exe under App Paths; per-user installs use HKCU.
fn from_app_paths(key: &str) -> Option<PathBuf> {
    let sub = format!(r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{key}");
    [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE].into_iter().find_map(|hive| {
        let path: String = RegKey::predef(hive).open_subkey(&sub).ok()?.get_value("").ok()?;
        let path = PathBuf::from(path.trim_matches('"'));
        path.is_file().then_some(path)
    })
}

const ASFW_ANY: u32 = u32::MAX;

#[link(name = "user32")]
unsafe extern "system" {
    fn AllowSetForegroundWindow(process_id: u32) -> i32;
}

/// No console flash, and the browser outlives Hopper.
pub fn detach(cmd: &mut Command) {
    cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
    // A running browser receives the request from its new process and would
    // otherwise be blocked by focus-stealing rules, opening behind Hopper.
    // SAFETY: plain Win32 call with no pointers.
    unsafe {
        AllowSetForegroundWindow(ASFW_ANY);
    }
}
