//! The desktop shell. The app itself is TypeScript running in the webview; this crate only wires up
//! the plugins it needs and reports what the webview cannot find out for itself.
//!
//! Keep it that way: anything about Redmine, diagnostics or the UI belongs in `src/`, where the
//! unit tests and the Android build reach it.

mod ai_setup;
mod automation;
mod credentials;
mod input_activity;
mod mcp;
mod microphone;
mod pointer;
#[cfg(desktop)]
mod single_instance;

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::Serialize;
use tauri::{Emitter, Manager};
use tauri_plugin_fs::FsExt;

/// The folder named by `GEMIREDMINE_DATA_DIR`, made absolute. Empty means unset.
///
/// A relative value is resolved against the working directory the app was started from.
/// `std::path::absolute` does not touch the disk, so the folder does not have to exist yet.
fn data_dir_from(value: Option<OsString>) -> Option<PathBuf> {
    let value = value.filter(|value| !value.is_empty())?;
    std::path::absolute(PathBuf::from(value)).ok()
}

fn data_dir_override() -> Option<PathBuf> {
    data_dir_from(std::env::var_os("GEMIREDMINE_DATA_DIR"))
}

/// What the webview cannot read from its own environment.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppEnvironment {
    /// The absolute `GEMIREDMINE_DATA_DIR`, when set.
    data_dir_override: Option<String>,
    tauri: &'static str,
    webview: String,
    os: &'static str,
    arch: &'static str,
}

#[tauri::command]
fn app_environment() -> AppEnvironment {
    AppEnvironment {
        data_dir_override: data_dir_override().map(|dir| dir.to_string_lossy().into_owned()),
        tauri: tauri::VERSION,
        webview: tauri::webview_version().unwrap_or_else(|_| "unknown".into()),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

/// The model services this computer is already set up for: a key in the environment, or in the configuration of
/// another tool of the same service. The settings screen offers them instead of asking the user for a key.
#[tauri::command]
fn assistant_system_setup(app: tauri::AppHandle) -> Vec<ai_setup::SystemAiSetup> {
    let home = app.path().home_dir().ok();
    ai_setup::findings(home.as_deref(), ai_setup::read_small_file)
}

/// The folder that holds a channel's database: the `GEMIREDMINE_DATA_DIR` folder when that is set, otherwise the
/// channel's folder `name` below the user's local data folder. The webview names the channel's folder, never a path,
/// so a request cannot place the folder somewhere else.
fn storage_dir_in(
    override_dir: Option<PathBuf>,
    local_data_dir: PathBuf,
    name: &str,
) -> Result<PathBuf, String> {
    if let Some(dir) = override_dir {
        return Ok(dir);
    }
    let plain = !name.is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if !plain {
        return Err(format!("{name:?} is not a folder name for the app's data"));
    }
    Ok(local_data_dir.join(name))
}

/// Makes the folder, and any parent that is missing. On systems with permission bits the new folders are private to
/// the user (0700), as the developer preview's are.
fn create_private_dir(dir: &Path) -> std::io::Result<()> {
    let mut builder = std::fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    std::os::unix::fs::DirBuilderExt::mode(&mut builder, 0o700);
    builder.create(dir)
}

/// `storage_dir_in` for this run of the app.
fn storage_dir(app: &tauri::AppHandle, name: &str) -> Result<PathBuf, String> {
    let local_data_dir = app
        .path()
        .local_data_dir()
        .map_err(|error| error.to_string())?;
    storage_dir_in(data_dir_override(), local_data_dir, name)
}

/// The usual form of a path that `canonicalize` gives on Windows: without the `\\?\` in front, which File Explorer
/// does not open.
#[cfg_attr(not(windows), allow(dead_code))]
fn without_verbatim_prefix(path: &str) -> String {
    match path.strip_prefix(r"\\?\") {
        Some(rest) => match rest.strip_prefix(r"UNC\") {
            Some(share) => format!(r"\\{share}"),
            None => rest.to_owned(),
        },
        None => path.to_owned(),
    }
}

/// Where the channel's folder really is, to show to the user. Windows keeps what an installed (MSIX) app writes to
/// `%LOCALAPPDATA%` in a folder of the package, and only the app itself finds it under the usual path. Everywhere
/// else, and while the folder does not exist, this is the path the app uses. Not for file access: the file plugin's
/// scope is the usual path.
#[tauri::command]
fn shown_data_dir(app: tauri::AppHandle, name: String) -> Result<String, String> {
    let dir = storage_dir(&app, &name)?;
    #[cfg(windows)]
    if let Ok(real) = dir.canonicalize() {
        return Ok(without_verbatim_prefix(&real.to_string_lossy()));
    }
    Ok(dir.to_string_lossy().into_owned())
}

/// Makes sure the folder of the channel's database exists and returns its path. The SQL plugin creates the database
/// file but not the folder around it, and the webview has no file access of its own in a stable build.
#[tauri::command]
fn prepare_storage_dir(app: tauri::AppHandle, name: String) -> Result<String, String> {
    let dir = storage_dir(&app, &name)?;
    create_private_dir(&dir)
        .map_err(|error| format!("Could not create {}: {error}", dir.display()))?;
    Ok(dir.to_string_lossy().into_owned())
}

/// Runs a call on the credential store on a thread of its own: the store can wait for the user, for example for the
/// password that unlocks the keyring, and the window must not stand still meanwhile.
async fn on_credentials<T: Send + 'static>(
    credentials: tauri::State<'_, Arc<credentials::Credentials>>,
    call: impl FnOnce(&credentials::Credentials) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let credentials = credentials.inner().clone();
    tauri::async_runtime::spawn_blocking(move || call(&credentials))
        .await
        .map_err(|error| error.to_string())?
}

/// Keeps the API key of a server in the system's credential store.
#[tauri::command]
async fn credential_save(
    credentials: tauri::State<'_, Arc<credentials::Credentials>>,
    server_id: String,
    token: String,
) -> Result<(), String> {
    on_credentials(credentials, move |store| store.save(&server_id, &token)).await
}

/// The API key kept for a server, or nothing.
#[tauri::command]
async fn credential_load(
    credentials: tauri::State<'_, Arc<credentials::Credentials>>,
    server_id: String,
) -> Result<Option<String>, String> {
    on_credentials(credentials, move |store| store.load(&server_id)).await
}

/// Forgets the API key of a server.
#[tauri::command]
async fn credential_delete(
    credentials: tauri::State<'_, Arc<credentials::Credentials>>,
    server_id: String,
) -> Result<(), String> {
    on_credentials(credentials, move |store| store.remove(&server_id)).await
}

/// The state of the MCP endpoint (src/mcp.rs): the requests that wait for the webview, and the endpoint while it runs.
pub struct McpState {
    bridge: Arc<mcp::Bridge>,
    endpoint: Mutex<Option<mcp::Endpoint>>,
}

impl McpState {
    fn new() -> Self {
        McpState {
            bridge: Arc::new(mcp::Bridge::default()),
            endpoint: Mutex::new(None),
        }
    }

    fn start(&self, app: tauri::AppHandle, token: String, port: u16) -> Result<(), String> {
        let mut endpoint = self
            .endpoint
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if endpoint
            .as_ref()
            .is_some_and(|running| running.port() == port)
        {
            return Ok(());
        }
        // The new endpoint binds first. A port that is taken fails here, and the endpoint that runs stays as it was.
        let next = mcp::start(app, Arc::clone(&self.bridge), token, port)?;
        *endpoint = Some(next);
        Ok(())
    }

    /// Restarts a running endpoint with another token, on the same port. The old token is refused from then on.
    fn rotate(&self, app: tauri::AppHandle, token: String) -> Result<(), String> {
        let mut endpoint = self
            .endpoint
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let Some(port) = endpoint.as_ref().map(mcp::Endpoint::port) else {
            return Ok(());
        };
        // The port is freed before it is bound again: the endpoint cannot share it with itself.
        *endpoint = None;
        *endpoint = Some(
            mcp::start(app, Arc::clone(&self.bridge), token, port).map_err(|error| {
                format!(
                    "The endpoint stopped, because it could not restart with the new token: {error}"
                )
            })?,
        );
        Ok(())
    }

    fn stop(&self) {
        *self
            .endpoint
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
    }
}

/// The bearer token of the MCP endpoint, made on first use. The settings show it to the user.
#[tauri::command]
async fn mcp_token(
    credentials: tauri::State<'_, Arc<credentials::Credentials>>,
) -> Result<String, String> {
    on_credentials(credentials, |store| store.mcp_token()).await
}

/// Starts the MCP endpoint on a port of 127.0.0.1, or moves it to another port.
#[tauri::command]
async fn mcp_start(
    app: tauri::AppHandle,
    credentials: tauri::State<'_, Arc<credentials::Credentials>>,
    mcp: tauri::State<'_, Arc<McpState>>,
    port: u16,
) -> Result<(), String> {
    if port < 1024 {
        return Err("The MCP port must be 1024 or more.".to_string());
    }
    let token = on_credentials(credentials, |store| store.mcp_token()).await?;
    let mcp = mcp.inner().clone();
    tauri::async_runtime::spawn_blocking(move || mcp.start(app, token, port))
        .await
        .map_err(|error| error.to_string())?
}

/// Replaces the bearer token. The one that was given out stops working, and a running endpoint restarts with the new one.
#[tauri::command]
async fn mcp_reset_token(
    app: tauri::AppHandle,
    credentials: tauri::State<'_, Arc<credentials::Credentials>>,
    mcp: tauri::State<'_, Arc<McpState>>,
) -> Result<String, String> {
    let token = on_credentials(credentials, |store| store.reset_mcp_token()).await?;
    let mcp = mcp.inner().clone();
    let restarted = token.clone();
    tauri::async_runtime::spawn_blocking(move || mcp.rotate(app, restarted))
        .await
        .map_err(|error| error.to_string())??;
    Ok(token)
}

/// Stops the MCP endpoint. Nothing listens after this returns.
#[tauri::command]
fn mcp_stop(mcp: tauri::State<'_, Arc<McpState>>) {
    mcp.stop();
}

/// The webview's answer to a request that the MCP endpoint forwarded, by the id it came with. An empty answer means
/// the request was a notification, which has no reply.
#[tauri::command]
fn mcp_respond(mcp: tauri::State<'_, Arc<McpState>>, id: u64, body: String) -> Result<(), String> {
    const LIMIT: usize = 4 * 1024 * 1024;
    if body.len() > LIMIT {
        return Err("The answer is too large.".to_string());
    }
    if mcp.bridge.respond(id, body) {
        Ok(())
    } else {
        Err("No request is waiting for that answer. It may have timed out.".to_string())
    }
}

/// Why this computer cannot say whether the keyboard or mouse is in use, or nothing when it can.
#[tauri::command]
async fn input_activity_problem() -> Option<String> {
    tauri::async_runtime::spawn_blocking(|| input_activity::system_source().err())
        .await
        .unwrap_or_else(|error| Some(error.to_string()))
}

/// Starts measuring input activity, for a plugin that the user turned on. Each minute goes to the main window as an event.
#[tauri::command]
fn input_activity_start(
    app: tauri::AppHandle,
    recorder: tauri::State<'_, input_activity::Recorder>,
) -> Result<(), String> {
    recorder.start(input_activity::system_source, move |minute| {
        let _ = app.emit_to("main", input_activity::MINUTE_EVENT, minute);
    })
}

/// Stops measuring input activity, and gives the minute that has not ended. Nothing is measured after this returns.
#[tauri::command]
fn input_activity_stop(
    recorder: tauri::State<'_, input_activity::Recorder>,
) -> Option<input_activity::Minute> {
    recorder.stop()
}

/// Opens the main window from its entry in the configuration, which has `create: false` so that it is made here: in a
/// WebDriver session on Windows it takes over the driver's browser arguments and data folder (automation.rs).
fn create_main_window(
    app: &tauri::App,
    #[cfg_attr(not(windows), allow(unused_variables))] webdriver: automation::WebDriverSettings,
) -> tauri::Result<()> {
    let config = app
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .cloned()
        .ok_or_else(|| tauri::Error::WindowNotFound)?;
    let builder = tauri::WebviewWindowBuilder::from_config(app, &config)?;
    #[cfg(windows)]
    let builder = {
        let builder = match webdriver.browser_arguments {
            Some(arguments) => builder.additional_browser_args(&arguments),
            None => builder,
        };
        match webdriver.user_data_folder {
            Some(folder) => builder.data_directory(folder),
            None => builder,
        }
    };
    builder.build()?;
    Ok(())
}

/// Whether the primary mouse button is held down anywhere on screen. The window layer needs it to follow a
/// view window that the user drags by its title bar. A synchronous command, so it runs on the main thread,
/// which GDK requires.
#[tauri::command]
fn primary_button_down(window: tauri::WebviewWindow) -> bool {
    pointer::primary_button_down(&window)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Before Tauri starts any thread (automation.rs).
    #[cfg(windows)]
    let webdriver = automation::take_settings();
    #[cfg(not(windows))]
    let webdriver = automation::WebDriverSettings::default();
    let builder = tauri::Builder::default();
    // One copy of the app runs per channel. This plugin has to be the first, so that a second copy hands over and
    // ends before it opens anything. The channels have their own identifiers, so they still run side by side.
    #[cfg(desktop)]
    let builder = builder.plugin(single_instance::init());
    builder
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_credential_vault::init())
        // The schema is created and updated by the TypeScript side (src/core/storage/migrations.ts), so the plugin has no
        // migrations of its own to run: the database is opened at a path that depends on the channel.
        .plugin(tauri_plugin_sql::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            app_environment,
            assistant_system_setup,
            primary_button_down,
            prepare_storage_dir,
            shown_data_dir,
            credential_save,
            credential_load,
            credential_delete,
            mcp_token,
            mcp_reset_token,
            mcp_start,
            mcp_stop,
            mcp_respond,
            input_activity_problem,
            input_activity_start,
            input_activity_stop
        ])
        .on_window_event(|window, event| {
            // View windows belong to the main window: when it is gone the app ends, whatever else is open.
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .setup(move |app| {
            // The keys are kept per channel: the identifier names the service in the credential store.
            let service = app.config().identifier.clone();
            app.manage(Arc::new(credentials::Credentials::new(
                service,
                credentials::native_store,
            )));
            app.manage(Arc::new(McpState::new()));
            app.manage(input_activity::Recorder::default());
            create_main_window(app, webdriver)?;
            // The capability files scope file access to the channel's own data folder. A folder chosen
            // with GEMIREDMINE_DATA_DIR is outside it, so allow that one explicitly.
            if let Some(dir) = data_dir_override() {
                app.fs_scope().allow_directory(&dir, true)?;
            }
            // Under Flatpak the window's app id must be the app's ID. The desktop shell finds a window's icon by the
            // desktop file of that name, and Flatpak installs it under the app ID. GTK sends its program class as the
            // app id, and by default that is the program name.
            #[cfg(target_os = "linux")]
            if let Ok(app_id) = std::env::var("FLATPAK_ID") {
                gdk::set_program_class(&app_id);
            }
            // The assistant's voice input records from the main window. WebKitGTK refuses the microphone there unless the
            // app allows it (microphone.rs).
            #[cfg(target_os = "linux")]
            if let Some(main) = app.get_webview_window("main") {
                microphone::allow_for(&main)?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Gemiredmine");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shows_a_real_path_as_file_explorer_writes_it() {
        assert_eq!(
            without_verbatim_prefix(
                r"\\?\C:\Users\a\AppData\Local\Packages\p\LocalCache\Local\gemiredmine"
            ),
            r"C:\Users\a\AppData\Local\Packages\p\LocalCache\Local\gemiredmine"
        );
        assert_eq!(
            without_verbatim_prefix(r"\\?\UNC\server\profiles\a"),
            r"\\server\profiles\a"
        );
        assert_eq!(without_verbatim_prefix(r"C:\Users\a"), r"C:\Users\a");
    }

    #[test]
    fn unset_or_empty_means_no_override() {
        assert_eq!(data_dir_from(None), None);
        assert_eq!(data_dir_from(Some(OsString::new())), None);
    }

    #[test]
    fn an_absolute_path_is_kept() {
        let dir = std::env::temp_dir().join("gemiredmine-data");
        assert_eq!(data_dir_from(Some(dir.clone().into_os_string())), Some(dir));
    }

    #[test]
    fn the_database_goes_in_the_channels_folder_below_the_local_data_folder() {
        let local = PathBuf::from("/home/alice/.local/share");
        assert_eq!(
            storage_dir_in(None, local.clone(), "gemiredmine-unstable"),
            Ok(local.join("gemiredmine-unstable"))
        );
    }

    #[test]
    fn the_data_dir_override_wins_and_needs_no_name() {
        let chosen = PathBuf::from("/tmp/chosen");
        assert_eq!(
            storage_dir_in(Some(chosen.clone()), PathBuf::from("/data"), ""),
            Ok(chosen)
        );
    }

    #[test]
    fn a_name_that_could_leave_the_local_data_folder_is_refused() {
        for name in [
            "",
            ".",
            "..",
            "../x",
            "a/b",
            "a\\b",
            "x y",
            "/etc",
            "C:\\Users",
        ] {
            assert!(
                storage_dir_in(None, PathBuf::from("/data"), name).is_err(),
                "{name:?}"
            );
        }
    }

    #[test]
    fn the_storage_folder_is_created_with_its_parents_and_may_exist_already() {
        let root = std::env::temp_dir().join(format!("gemiredmine-storage-{}", std::process::id()));
        let dir = root.join("one").join("two");
        create_private_dir(&dir).unwrap();
        create_private_dir(&dir).unwrap();
        assert!(dir.is_dir());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(&dir).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o700);
        }
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_relative_path_is_resolved_against_the_working_directory() {
        let resolved = data_dir_from(Some(OsString::from("some/folder"))).unwrap();
        assert!(resolved.is_absolute());
        assert!(resolved.ends_with("some/folder"));
    }
}
