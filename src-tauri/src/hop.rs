//! Same rule as src/core/hop.ts `pickNext`, used when no window is open
//! (global shortcut, tray menu).

use crate::store::{AccountView, DataView};

pub fn pick_next<'a>(data: &'a DataView, provider: &str, tag: Option<&str>, now: i64) -> Option<&'a AccountView> {
    data.accounts
        .iter()
        .filter(|a| a.provider == provider && tag.is_none_or(|t| a.tag == t) && a.is_ready(now))
        .min_by_key(|a| (a.last_used_at.unwrap_or(-1), a.created_at))
}

pub fn next_reset(data: &DataView, now: i64) -> Option<i64> {
    data.accounts.iter().filter_map(|a| a.reset_at).filter(|&t| t > now).min()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn account(id: &str, last_used: Option<i64>, reset: Option<i64>) -> AccountView {
        AccountView {
            id: id.into(),
            provider: "claude".into(),
            last_used_at: last_used,
            reset_at: reset,
            ..Default::default()
        }
    }

    #[test]
    fn picks_least_recently_used_ready_account() {
        let data = DataView {
            accounts: vec![
                account("late", Some(50), None),
                account("early", Some(10), None),
                account("resting", None, Some(1_000)),
            ],
            ..Default::default()
        };
        assert_eq!(pick_next(&data, "claude", None, 100).map(|a| a.id.as_str()), Some("early"));
        assert_eq!(next_reset(&data, 100), Some(1_000));
        assert!(pick_next(&data, "gemini", None, 100).is_none());
    }
}
