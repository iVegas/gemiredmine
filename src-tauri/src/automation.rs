//! What a WebDriver session on Windows needs from the main window.
//!
//! msedgedriver starts the app and gives WebView2 its debugging port and data folder through two environment
//! variables. WebView2 ignores them when the app passes browser arguments of its own, which wry always does, and an
//! app that runs elevated (as on GitHub's Windows runners) ignores them since WebView2 150 in any case. So in a
//! WebDriver session the app reads them itself and hands them to WebView2 through its options. tauri-driver marks the
//! session with `TAURI_WEBVIEW_AUTOMATION=true`; without it nothing changes.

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
#[cfg_attr(not(windows), allow(dead_code))]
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

/// The settings to forward in this process.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn settings() -> WebDriverSettings {
    settings_from(
        std::env::var_os(AUTOMATION),
        std::env::var_os(BROWSER_ARGUMENTS),
        std::env::var_os(USER_DATA_FOLDER),
    )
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
