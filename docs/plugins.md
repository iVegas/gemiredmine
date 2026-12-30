# Plugins

A plugin adds a feature to the app without being part of it. This is a proof of concept: the app has one plugin, activity
tracking, which comes with the app and is off. Plugins from outside cannot be loaded yet; "Plugins from outside" below says
what that takes.

## Where things are

| Part | Where |
| --- | --- |
| The contract: manifest, context, status | `src/shared/plugins.ts` |
| The list of plugins that come with the app | `src/mainview/plugins.ts` |
| Starting and stopping them, and what each one gets | `src/mainview/lib/plugin-host.ts` |
| The switch, the settings and the report | `src/mainview/components/PluginSettings.svelte` |
| The line above the user's work while something is recorded | `src/mainview/components/PluginNotices.svelte`, in every layout |
| What a server offers | `src/shared/server-features.ts` |
| Activity tracking | `src/plugins/activity-tracking/` |
| Whether the keyboard or mouse is in use | `src-tauri/src/input_activity.rs`, `src/mainview/lib/input-activity.ts` |

## Rules

- **Off until the user turns it on, for one server at a time.** What a plugin records for one Redmine is of no concern to
  another. A plugin runs once for each server it is on for, while the user is signed in there.
- **A plugin gets what its manifest names, and nothing else.** `contextFor` in the host builds that. The user sees what a
  plugin records before turning it on.
- **A plugin never sees the API key.** It hands JSON to the app, which sends it to the plugin's own feature of the server.
  It cannot reach the rest of Redmine that way.
- **What records the user is always in sight.** The app draws that line, not the plugin.
- **Activity goes to the user's own Redmine server and nowhere else.** The app has no telemetry, and a plugin is no way
  around that.
- **A plugin has no screen of its own.** It declares its settings and shows a status and a table, and the app draws them.
  So it looks right in every layout, and the same contract works for a plugin that may not touch the page.
- Turning a plugin off stops it at once and deletes what it kept on this computer. Removing the server does the same.

Plugins run in the main window only. View windows show no plugin settings.

## Adding a plugin that comes with the app

Write it in a folder of its own in `src/plugins/`, importing only `src/shared/plugins.ts`
(`src/plugins/__tests__/plugin-boundary.spec.ts` checks that), and add it to `PLUGINS`. When it needs something that the
context does not have, add that to the contract as a permission of its own, as plain data and promises.

## Plugins from outside

Not built, on purpose. The app's webview holds the API keys of the user's servers, and code that runs in it can read them,
whatever the contract says. The boundary above is a rule for our own code, not a wall. Before the app loads code that
someone else wrote, it needs:

1. **A sandbox.** Each plugin in a frame with `sandbox="allow-scripts"`, or in a worker, with an origin and a content
   security policy of its own that allow no network. It must have no access to Tauri's commands: today every command answers
   the main window, whoever in it asks.
2. **The contract as messages.** Everything in `PluginContext` is data or a promise of data, so it can travel through
   `postMessage`. The host checks each call against the manifest, as `contextFor` does now.
3. **A way to install.** A file or folder that the user picks, with the manifest shown first, and asked again when an update
   wants more permissions. No downloads from inside a plugin.
4. **A decision on trust.** Signed plugins, a reviewed list, or any file at the user's own risk.

`input-activity` should stay with plugins that come with the app until there is an answer to 4.

## Activity tracking

While the timer runs on a task, it records in how many seconds of each ten minutes the keyboard or mouse was used, as
Hubstaff does. It reads the `timers` store through the host and has no timer of its own.

- **It never learns which key was pressed.** The Rust side asks the system one question a second: how long ago was the last
  input? There is no keyboard hook, and there must never be one.
- **Idle time** is a stretch without input of the length the user chose. It is marked from its first minute, so a segment
  that was sent already can change; it is then sent again under the same id. Idle time is not taken off the timer.
- **Sending.** Finished segments go to the server at every ten minutes of the clock and when the timer stops. What could not
  be sent stays on this computer and is tried again every minute, for up to 14 days.
- Time the computer sleeps or the app is closed has no activity, although the timer counts it.

| System | Works | How |
| --- | --- | --- |
| Windows | yes | `GetLastInputInfo` |
| Linux: Hyprland, KDE Plasma, Sway, COSMIC, niri | yes | the Wayland protocol `ext-idle-notify-v1`, version 2 |
| Linux: GNOME | yes | `org.gnome.Mutter.IdleMonitor` on D-Bus, for which the Flatpak has a permission |
| Linux: other X11 sessions, and compositors with version 1 of the protocol | no | version 1 stays quiet while a film plays, which would count as work |
| Android | no | an app is not told about input in other apps |

Where it does not work, the switch is off and says why. To see what a desktop reports, run
`cargo test --manifest-path src-tauri/Cargo.toml --lib this_desktop -- --ignored --nocapture`.

## What the server needs

Redmine's API does not say which plugins a server has, so the app asks an address that only the companion plugin has. That
plugin does not exist yet. `scripts/dev/mock-redmine.mjs` stands in for it, and with `--no-companion` for a Redmine without it.
`--features-off` shows one where the feature is switched off.

`GET /gemiredmine/features.json` lists the features for the user who asks. A 404 means that there are none. `reason` is shown
to the user as it is.

```json
{ "api_version": 1, "features": { "activity_tracking": { "version": 1, "available": true, "reason": null } } }
```

`POST /gemiredmine/activity_tracking/segments.json` takes up to 100 segments. One that is sent again under the same `id`
replaces the earlier one.

```json
{
  "segments": [
    {
      "id": "0b9f6c1e-58a4-4d0e-9a57-6f1f3c0f7f11:2997708",
      "session_id": "0b9f6c1e-58a4-4d0e-9a57-6f1f3c0f7f11",
      "issue_id": 12,
      "started_at": "2026-12-30T10:00:00.000Z",
      "tracked_seconds": 600,
      "active_seconds": 312,
      "idle_seconds": 0
    }
  ]
}
```

The answer is `{ "accepted": ["<id>"], "rejected": [{ "id": "<id>", "error": "<sentence>" }] }`. The app shows a rejected segment
with its reason and does not send it again. One that is in neither list, and any request that fails, is tried again.

A 403 means that the user may not use the feature any more, such as when an administrator switched it off. The app then asks for the
features again and shows the `reason`. The segments stay on the computer for up to 14 days, in case the feature comes back.
