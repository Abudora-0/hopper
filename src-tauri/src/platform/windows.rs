use std::ffi::c_void;
use std::os::windows::process::CommandExt;
use std::ptr::{null, null_mut};
use std::path::{Path, PathBuf};
use std::process::Command;

use winreg::RegKey;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

use super::{DataDirSpec, ExeSpec, Install};

const DETACHED_PROCESS: u32 = 0x0000_0008;
const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;

pub fn find_install(exe: &ExeSpec, data: &DataDirSpec) -> Option<Install> {
    let (var, rel) = data.windows;
    let data_dir = std::env::var_os(var).map(|base| Path::new(&base).join(rel)).filter(|d| d.is_dir());
    Some(Install { exe: find_exe(exe)?, data_dir })
}

fn find_exe(spec: &ExeSpec) -> Option<PathBuf> {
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

const SW_SHOWNORMAL: i32 = 1;

#[link(name = "user32")]
unsafe extern "system" {
    fn AllowSetForegroundWindow(process_id: u32) -> i32;
}

#[link(name = "shell32")]
unsafe extern "system" {
    fn ShellExecuteW(
        hwnd: *mut c_void,
        operation: *const u16,
        file: *const u16,
        parameters: *const u16,
        directory: *const u16,
        show: i32,
    ) -> isize;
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

/// Hands a link or folder to its default handler, the same way Explorer would.
pub fn open(url: &str) -> Result<(), String> {
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let (operation, file) = (wide("open"), wide(url));
    // SAFETY: both strings are NUL-terminated and outlive the call.
    let code = unsafe {
        AllowSetForegroundWindow(ASFW_ANY);
        ShellExecuteW(null_mut(), operation.as_ptr(), file.as_ptr(), null(), null(), SW_SHOWNORMAL)
    };
    // Values above 32 mean success.
    if code > 32 { Ok(()) } else { Err(format!("Could not open {url} (error {code}).")) }
}
