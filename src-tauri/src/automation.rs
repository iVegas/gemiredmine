//! What a WebDriver session on Windows needs from the main window.
//!
//! msedgedriver starts the app and gives WebView2 its debugging port and data folder through two environment
//! variables. WebView2 ignores the browser arguments in the variable when the app passes arguments of its own, which
//! wry always does, so the port never opens and msedgedriver finds no `DevToolsActivePort` file. On GitHub's Windows
//! runners it did take the data folder from the other variable. So in a WebDriver session the app reads both itself
//! and hands them to the main window's WebView2 through its options. tauri-driver marks the session with
//! `TAURI_WEBVIEW_AUTOMATION=true`; without it nothing changes.

// Only Windows reads these; the tests run everywhere.
#![cfg_attr(not(windows), allow(dead_code))]

use std::ffi::OsString;
use std::path::PathBuf;

/// The variable that tauri-driver sets for the app it starts.
const AUTOMATION: &str = "TAURI_WEBVIEW_AUTOMATION";
/// The browser arguments that msedgedriver wants, among them `--remote-debugging-port`.
const BROWSER_ARGUMENTS: &str = "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS";
/// The data folder in which msedgedriver waits for WebView2's `DevToolsActivePort` file.
const USER_DATA_FOLDER: &str = "WEBVIEW2_USER_DATA_FOLDER";

/// The browser arguments and data folder that the main webview takes over from the WebDriver session.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct WebDriverSettings {
    pub browser_arguments: Option<String>,
    pub user_data_folder: Option<PathBuf>,
}

/// The settings to forward, from the values of the three variables. Outside a WebDriver session, none.
pub fn settings_from(
    automation: Option<OsString>,
    browser_arguments: Option<OsString>,
    user_data_folder: Option<OsString>,
) -> WebDriverSettings {
    if automation.as_deref() != Some("true".as_ref()) {
        return WebDriverSettings::default();
    }
    let non_empty = |value: Option<OsString>| value.filter(|value| !value.is_empty());
    WebDriverSettings {
        browser_arguments: non_empty(browser_arguments)
            .map(|value| value.to_string_lossy().into_owned()),
        user_data_folder: non_empty(user_data_folder).map(PathBuf::from),
    }
}

/// Takes the settings to forward out of this process's environment. Call it first thing, while the app has one thread.
///
/// Every later webview would read the folder from the environment too, but with the app's own browser arguments.
/// WebView2 refuses a second set of arguments for a data folder that is in use, so view windows would fail to open.
/// Without the variables they keep Tauri's defaults and a data folder of their own; only the main window is driven.
pub fn take_settings() -> WebDriverSettings {
    let settings = settings_from(
        std::env::var_os(AUTOMATION),
        std::env::var_os(BROWSER_ARGUMENTS),
        std::env::var_os(USER_DATA_FOLDER),
    );
    if settings != WebDriverSettings::default() {
        // SAFETY: run() calls this before it starts Tauri, so no other thread reads the environment yet.
        unsafe {
            std::env::remove_var(BROWSER_ARGUMENTS);
            std::env::remove_var(USER_DATA_FOLDER);
        }
    }
    settings
}

#[cfg(test)]
mod tests {
    use super::*;

    fn some(value: &str) -> Option<OsString> {
        Some(OsString::from(value))
    }

    #[test]
    fn outside_a_webdriver_session_nothing_is_forwarded() {
        let args = some("--remote-debugging-port=0");
        let folder = some(r"C:\Temp\scoped_dir");
        assert_eq!(
            settings_from(None, args.clone(), folder.clone()),
            WebDriverSettings::default()
        );
        assert_eq!(
            settings_from(some("false"), args, folder),
            WebDriverSettings::default()
        );
    }

    #[test]
    fn in_a_webdriver_session_both_are_forwarded() {
        let settings = settings_from(
            some("true"),
            some("--enable-automation --remote-debugging-port=0"),
            some(r"C:\Temp\scoped_dir"),
        );
        assert_eq!(
            settings,
            WebDriverSettings {
                browser_arguments: Some(
                    "--enable-automation --remote-debugging-port=0".to_string()
                ),
                user_data_folder: Some(PathBuf::from(r"C:\Temp\scoped_dir")),
            }
        );
    }

    #[test]
    fn empty_or_missing_values_keep_the_apps_own() {
        assert_eq!(
            settings_from(some("true"), some(""), None),
            WebDriverSettings::default()
        );
        assert_eq!(
            settings_from(some("true"), None, some("")),
            WebDriverSettings::default()
        );
    }
}
