//! One copy of the app runs per channel. A second start hands over to the running copy, which comes forward, and ends.
//! The channels have their own identifiers, so they still run side by side.

use std::error::Error;
use std::time::Duration;

use tauri::plugin::{Plugin, TauriPlugin};
use tauri::{AppHandle, Manager, RunEvent, Wry};

const ATTEMPTS: u32 = 20;
const PAUSE: Duration = Duration::from_millis(100);

/// `tauri-plugin-single-instance`, started again when it fails.
///
/// On Linux it fails when the other copy leaves the D-Bus session before it answers, because it was quitting. The name
/// is free then, so another attempt makes this copy the running one. A plugin can be initialised only once, so each
/// attempt makes a new one. The plugin has a setup and an event handler, and no commands or scripts to pass on.
pub struct SingleInstance(Option<TauriPlugin<Wry>>);

pub fn init() -> SingleInstance {
    SingleInstance(None)
}

impl Plugin<Wry> for SingleInstance {
    fn name(&self) -> &'static str {
        "single-instance"
    }

    /// Ends the process here when another copy runs and has taken over.
    fn initialize(
        &mut self,
        app: &AppHandle,
        config: serde_json::Value,
    ) -> Result<(), Box<dyn Error>> {
        self.0 = Some(retry(ATTEMPTS, PAUSE, || {
            let mut plugin = tauri_plugin_single_instance::init(|app, _args, _cwd| {
                show_main_window(app);
            });
            plugin.initialize(app, config.clone()).map(|()| plugin)
        })?);
        Ok(())
    }

    /// Frees the name when the app ends.
    fn on_event(&mut self, app: &AppHandle, event: &RunEvent) {
        if let Some(plugin) = &mut self.0 {
            plugin.on_event(app, event);
        }
    }
}

/// Brings the main window forward, for a second start of the app.
fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// Runs `attempt` until it succeeds, `attempts` times at most, with a pause in between. Gives the last error.
fn retry<T, E>(
    attempts: u32,
    pause: Duration,
    mut attempt: impl FnMut() -> Result<T, E>,
) -> Result<T, E> {
    for _ in 1..attempts {
        if let Ok(value) = attempt() {
            return Ok(value);
        }
        std::thread::sleep(pause);
    }
    attempt()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Fails until the call number `succeeds_at`. Returns the result and the number of calls.
    fn run(attempts: u32, succeeds_at: u32) -> (Result<u32, u32>, u32) {
        let mut calls = 0;
        let result = retry(attempts, Duration::ZERO, || {
            calls += 1;
            if calls >= succeeds_at {
                Ok(calls)
            } else {
                Err(calls)
            }
        });
        (result, calls)
    }

    #[test]
    fn a_first_success_is_the_only_attempt() {
        assert_eq!(run(3, 1), (Ok(1), 1));
    }

    #[test]
    fn tries_again_after_a_failure() {
        assert_eq!(run(3, 3), (Ok(3), 3));
    }

    #[test]
    fn gives_up_with_the_last_error() {
        assert_eq!(run(3, 4), (Err(3), 3));
    }
}
