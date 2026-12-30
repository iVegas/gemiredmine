//! In how many seconds of a minute the keyboard or mouse was used, for the activity tracking plugin (docs/plugins.md).
//!
//! The only thing this asks the system is how long ago the last input was. No system tells which key it was, where the
//! pointer is or which window got it, so the app cannot know that either: there is no keyboard hook here, and there
//! must never be one. A second counts as active when the last input is less than a second old, which is how Hubstaff
//! counts too.
//!
//! It runs on a thread of its own, because a webview slows its timers down while its window is hidden, and only from
//! `start` to `stop`.
//!
//! - Windows: `GetLastInputInfo`.
//! - Linux: the Wayland protocol `ext-idle-notify-v1`, version 2 (Hyprland, KDE Plasma, Sway, COSMIC and others), and
//!   GNOME's own idle monitor on D-Bus. Other X11 sessions have no source yet.
//! - Android: an app is not told about input in other apps, so there is no source.

use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::sync::{Mutex, MutexGuard};
use std::thread::JoinHandle;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::Serialize;

/// The event that carries a measured minute to the main window.
pub const MINUTE_EVENT: &str = "input-activity-minute";

const SECOND: Duration = Duration::from_secs(1);

/// Something that knows how long ago the last input was.
pub trait IdleSource {
    fn idle(&mut self) -> Result<Duration, String>;
}

/// What was measured in one minute by the clock.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Minute {
    /// Its start, in seconds since 1970
    pub started_at: u64,
    pub tracked_seconds: u32,
    pub active_seconds: u32,
}

/// Counts seconds in minutes by the clock.
#[derive(Default)]
struct Meter {
    current: Option<Minute>,
}

impl Meter {
    /// Counts one second at `now` (seconds since 1970). Gives the minute before it when `now` is in another one, which
    /// is also how a computer that slept starts anew: the time it slept is in no minute.
    fn count(&mut self, now: u64, active: bool) -> Option<Minute> {
        let started_at = now - now % 60;
        let finished = match &self.current {
            Some(minute) if minute.started_at != started_at => self.current.take(),
            _ => None,
        };
        let minute = self.current.get_or_insert(Minute {
            started_at,
            tracked_seconds: 0,
            active_seconds: 0,
        });
        // A thread that woke up early must not find more than 60 seconds in a minute.
        if minute.tracked_seconds < 60 {
            minute.tracked_seconds += 1;
            minute.active_seconds += u32::from(active);
        }
        finished
    }
}

struct Running {
    stop: Sender<()>,
    thread: JoinHandle<Option<Minute>>,
}

/// The measurement of this run of the app, when there is one.
#[derive(Default)]
pub struct Recorder {
    running: Mutex<Option<Running>>,
}

impl Recorder {
    fn lock(&self) -> MutexGuard<'_, Option<Running>> {
        self.running
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Measures until `stop`, and hands over every minute that is over. Fails when there is no source. A measurement
    /// that runs already goes on.
    pub fn start<S: IdleSource>(
        &self,
        source: impl FnOnce() -> Result<S, String> + Send + 'static,
        report: impl Fn(Minute) + Send + 'static,
    ) -> Result<(), String> {
        let mut running = self.lock();
        if running
            .as_ref()
            .is_some_and(|current| !current.thread.is_finished())
        {
            return Ok(());
        }
        let (stop, stopped) = channel();
        let (ready, outcome) = channel();
        // The source is made on the thread that uses it, so it does not have to be one that can move between threads.
        let thread = std::thread::Builder::new()
            .name("input-activity".into())
            .spawn(move || match source() {
                Ok(source) => {
                    let _ = ready.send(Ok(()));
                    measure(source, &stopped, report)
                }
                Err(problem) => {
                    let _ = ready.send(Err(problem));
                    None
                }
            })
            .map_err(|error| error.to_string())?;
        outcome
            .recv()
            .map_err(|_| "Measuring input activity stopped at once.".to_string())??;
        *running = Some(Running { stop, thread });
        Ok(())
    }

    /// Ends the measurement and gives the minute that is not over, or nothing.
    pub fn stop(&self) -> Option<Minute> {
        let Running { stop, thread } = self.lock().take()?;
        let _ = stop.send(());
        thread.join().ok().flatten()
    }
}

/// Takes one measurement a second until it is told to stop. A second in which the source fails is not counted: nothing is
/// known about it, and calling it idle would be wrong.
fn measure(
    mut source: impl IdleSource,
    stopped: &Receiver<()>,
    report: impl Fn(Minute),
) -> Option<Minute> {
    let mut meter = Meter::default();
    let mut next = Instant::now() + SECOND;
    loop {
        match stopped.recv_timeout(next.saturating_duration_since(Instant::now())) {
            Err(RecvTimeoutError::Timeout) => {}
            _ => return meter.current,
        }
        // On time again after a delay, instead of catching up with a burst.
        next = (next + SECOND).max(Instant::now());
        let Ok(idle) = source.idle() else { continue };
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |time| time.as_secs());
        if let Some(minute) = meter.count(now, idle < SECOND) {
            report(minute);
        }
    }
}

#[cfg(windows)]
pub fn system_source() -> Result<windows_source::LastInput, String> {
    let mut source = windows_source::LastInput;
    source.idle().map(|_| source)
}

#[cfg(windows)]
mod windows_source {
    use super::IdleSource;
    use std::time::Duration;
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

    pub struct LastInput;

    impl IdleSource for LastInput {
        fn idle(&mut self) -> Result<Duration, String> {
            let mut info = LASTINPUTINFO {
                cbSize: size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };
            // SAFETY: `info` is a valid structure of the size it names, and the call only writes to it.
            let (known, now) = unsafe { (GetLastInputInfo(&mut info), GetTickCount()) };
            if known == 0 {
                return Err("Windows does not say when the last input was.".to_string());
            }
            // Both are milliseconds since the start in 32 bits, which begin again after 49 days.
            Ok(Duration::from_millis(now.wrapping_sub(info.dwTime).into()))
        }
    }
}

#[cfg(target_os = "linux")]
pub fn system_source() -> Result<linux_source::Source, String> {
    linux_source::Source::open()
}

#[cfg(target_os = "linux")]
mod linux_source {
    use super::{IdleSource, SECOND};
    use std::time::{Duration, Instant};
    use wayland_client::backend::WaylandError;
    use wayland_client::globals::{GlobalListContents, registry_queue_init};
    use wayland_client::protocol::{wl_registry::WlRegistry, wl_seat::WlSeat};
    use wayland_client::{Connection, Dispatch, EventQueue, QueueHandle, delegate_noop};
    use wayland_protocols::ext::idle_notify::v1::client::ext_idle_notification_v1::{
        Event, ExtIdleNotificationV1,
    };
    use wayland_protocols::ext::idle_notify::v1::client::ext_idle_notifier_v1::ExtIdleNotifierV1;

    const NO_SOURCE: &str = "This desktop does not tell apps whether the keyboard or mouse is in use. It works on GNOME, KDE Plasma, Hyprland, Sway and other Wayland desktops with the ext-idle-notify protocol.";

    pub enum Source {
        Wayland(Box<Wayland>),
        Gnome(Gnome),
    }

    impl Source {
        pub fn open() -> Result<Self, String> {
            if let Some(wayland) = Wayland::open() {
                return Ok(Source::Wayland(Box::new(wayland)));
            }
            Gnome::open()
                .map(Source::Gnome)
                .ok_or_else(|| NO_SOURCE.to_string())
        }
    }

    impl IdleSource for Source {
        fn idle(&mut self) -> Result<Duration, String> {
            match self {
                Source::Wayland(source) => source.idle(),
                Source::Gnome(source) => source.idle(),
            }
        }
    }

    /// The compositor says when there was no input for a second, and when there is input again.
    pub struct Wayland {
        queue: EventQueue<Seat>,
        seat: Seat,
    }

    struct Seat {
        /// When the last input was, or nothing while the seat is in use
        quiet_since: Option<Instant>,
    }

    impl Wayland {
        fn open() -> Option<Self> {
            let connection = Connection::connect_to_env().ok()?;
            let (globals, mut queue) = registry_queue_init::<Seat>(&connection).ok()?;
            let handle = queue.handle();
            // Version 2 has the notification that looks at input alone. That of version 1 also stays quiet while a
            // film plays, which would count as hours of typing.
            let notifier: ExtIdleNotifierV1 = globals.bind(&handle, 2..=2, ()).ok()?;
            let wl_seat: WlSeat = globals.bind(&handle, 1..=1, ()).ok()?;
            notifier.get_input_idle_notification(SECOND.as_millis() as u32, &wl_seat, &handle, ());
            // The compositor speaks up when the seat has been quiet for a second, and says nothing while it is in use.
            let mut seat = Seat { quiet_since: None };
            queue.roundtrip(&mut seat).ok()?;
            Some(Wayland { queue, seat })
        }

        fn idle(&mut self) -> Result<Duration, String> {
            let lost = |error: String| format!("The desktop closed the connection: {error}");
            loop {
                self.queue
                    .dispatch_pending(&mut self.seat)
                    .map_err(|error| lost(error.to_string()))?;
                self.queue
                    .flush()
                    .map_err(|error| lost(error.to_string()))?;
                let Some(guard) = self.queue.prepare_read() else {
                    continue;
                };
                // The socket does not block: what has arrived is read, and nothing is waited for.
                match guard.read() {
                    Ok(0) => break,
                    Ok(_) => {}
                    Err(WaylandError::Io(error))
                        if error.kind() == std::io::ErrorKind::WouldBlock =>
                    {
                        break;
                    }
                    Err(error) => return Err(lost(error.to_string())),
                }
            }
            Ok(self
                .seat
                .quiet_since
                .map_or(Duration::ZERO, |since| since.elapsed()))
        }
    }

    impl Dispatch<ExtIdleNotificationV1, ()> for Seat {
        fn event(
            seat: &mut Self,
            _: &ExtIdleNotificationV1,
            event: Event,
            _: &(),
            _: &Connection,
            _: &QueueHandle<Self>,
        ) {
            match event {
                Event::Idled => seat.quiet_since = Some(Instant::now() - SECOND),
                Event::Resumed => seat.quiet_since = None,
                _ => {}
            }
        }
    }

    impl Dispatch<WlRegistry, GlobalListContents> for Seat {
        fn event(
            _: &mut Self,
            _: &WlRegistry,
            _: <WlRegistry as wayland_client::Proxy>::Event,
            _: &GlobalListContents,
            _: &Connection,
            _: &QueueHandle<Self>,
        ) {
        }
    }

    delegate_noop!(Seat: ExtIdleNotifierV1);
    delegate_noop!(Seat: ignore WlSeat);

    /// GNOME's compositor has no such protocol, and answers the question over D-Bus instead. A Flatpak needs
    /// `--talk-name=org.gnome.Mutter.IdleMonitor` for it (scripts/release/flatpak-manifest.mjs).
    pub struct Gnome {
        monitor: zbus::blocking::Proxy<'static>,
    }

    impl Gnome {
        fn open() -> Option<Self> {
            let connection = zbus::blocking::Connection::session().ok()?;
            let monitor = zbus::blocking::Proxy::new(
                &connection,
                "org.gnome.Mutter.IdleMonitor",
                "/org/gnome/Mutter/IdleMonitor/Core",
                "org.gnome.Mutter.IdleMonitor",
            )
            .ok()?;
            let mut gnome = Gnome { monitor };
            gnome.idle().ok().map(|_| gnome)
        }

        fn idle(&mut self) -> Result<Duration, String> {
            self.monitor
                .call::<_, _, u64>("GetIdletime", &())
                .map(Duration::from_millis)
                .map_err(|error| error.to_string())
        }
    }
}

#[cfg(not(any(windows, target_os = "linux")))]
pub fn system_source() -> Result<NoSource, String> {
    Err("On this device an app is not told whether you use other apps, so activity cannot be measured. It works on Windows and Linux.".to_string())
}

/// Never made: `system_source` fails where this is its type.
#[cfg(not(any(windows, target_os = "linux")))]
pub enum NoSource {}

#[cfg(not(any(windows, target_os = "linux")))]
impl IdleSource for NoSource {
    fn idle(&mut self) -> Result<Duration, String> {
        match *self {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 2026-12-30T10:00:00Z, the start of a minute
    const TEN: u64 = 1_798_624_800;

    fn minute(started_at: u64, tracked_seconds: u32, active_seconds: u32) -> Minute {
        Minute {
            started_at,
            tracked_seconds,
            active_seconds,
        }
    }

    #[test]
    fn a_minute_is_handed_over_when_the_next_one_begins() {
        let mut meter = Meter::default();
        for second in 0..60 {
            assert_eq!(meter.count(TEN + second, second < 15), None);
        }
        assert_eq!(meter.count(TEN + 60, true), Some(minute(TEN, 60, 15)));
        assert_eq!(meter.current, Some(minute(TEN + 60, 1, 1)));
    }

    #[test]
    fn the_time_a_computer_slept_is_in_no_minute() {
        let mut meter = Meter::default();
        meter.count(TEN + 58, true);
        meter.count(TEN + 59, false);
        assert_eq!(meter.count(TEN + 3600, false), Some(minute(TEN, 2, 1)));
        assert_eq!(meter.current, Some(minute(TEN + 3600, 1, 0)));
    }

    #[test]
    fn a_minute_never_has_more_than_sixty_seconds() {
        let mut meter = Meter::default();
        for _ in 0..70 {
            meter.count(TEN, true);
        }
        assert_eq!(meter.current, Some(minute(TEN, 60, 60)));
    }

    struct Fixed(Result<Duration, String>);

    impl IdleSource for Fixed {
        fn idle(&mut self) -> Result<Duration, String> {
            self.0.clone()
        }
    }

    /// Measures for a bit more than two seconds and adds up what came out. The minute can change meanwhile.
    fn measured(source: Fixed) -> (u32, u32) {
        let recorder = Recorder::default();
        let (sender, minutes) = channel();
        recorder
            .start(
                move || Ok(source),
                move |minute| sender.send(minute).unwrap(),
            )
            .unwrap();
        std::thread::sleep(Duration::from_millis(2300));
        let rest = recorder.stop();
        assert_eq!(recorder.stop(), None);
        minutes
            .try_iter()
            .chain(rest)
            .fold((0, 0), |(tracked, active), minute| {
                (
                    tracked + minute.tracked_seconds,
                    active + minute.active_seconds,
                )
            })
    }

    #[test]
    fn a_second_with_input_in_it_is_active() {
        assert_eq!(measured(Fixed(Ok(Duration::from_millis(400)))), (2, 2));
    }

    #[test]
    fn a_second_without_input_is_tracked_and_not_active() {
        assert_eq!(measured(Fixed(Ok(SECOND))), (2, 0));
    }

    #[test]
    fn a_second_that_could_not_be_measured_is_not_tracked() {
        assert_eq!(measured(Fixed(Err("gone".into()))), (0, 0));
    }

    /// For a look at a real desktop: `cargo test --lib this_desktop -- --ignored --nocapture`, with and without moving the
    /// mouse meanwhile.
    #[test]
    #[ignore = "needs a desktop, and prints what it measures"]
    fn this_desktop() {
        let recorder = Recorder::default();
        recorder
            .start(system_source, |minute| println!("{minute:?}"))
            .unwrap();
        std::thread::sleep(Duration::from_millis(8500));
        println!("{:?}", recorder.stop());
    }

    #[test]
    fn starting_fails_with_the_reason_when_there_is_no_source() {
        let recorder = Recorder::default();
        let started = recorder.start(|| Err::<Fixed, _>("no source".to_string()), |_| {});
        assert_eq!(started, Err("no source".to_string()));
        assert_eq!(recorder.stop(), None);
    }
}
