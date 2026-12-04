use std::env;
use std::path::PathBuf;

use super::ExeSpec;

pub fn find_exe(spec: &ExeSpec) -> Option<PathBuf> {
    let path = env::var_os("PATH")?;
    env::split_paths(&path)
        .flat_map(|dir| spec.linux_bins.iter().map(move |bin| dir.join(bin)))
        .find(|p| p.is_file())
}

pub fn config_dir() -> Option<PathBuf> {
    env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))
}
