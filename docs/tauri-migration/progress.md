# Tauri 2 migration: progress

**Start here.** This file says what is done, what is next, and how to check it. The reasoning and the full
specification of the remaining work are in [`plan.md`](./plan.md).

*Last updated 2026-12-30 (plugins, and activity tracking as the first one; see "Plugins and activity tracking"). Before: 2026-12-30 (a timer for tasks; see "The timer in the end-to-end tests"). Before: 2026-12-29 (the webview's storage in the Windows tests; see "The webview's storage in the Windows tests"). Before: 2026-12-27 (a start while the last copy quits; see "A start while the last copy is quitting"). Before: 2026-12-23 (MIT licence; see "Decisions before stable"). Before: 2026-12-22 (Capacitor removed; see "Android"). Before: 2026-12-22 (gate G5 on a Windows runner; see "Gate G5: the MSIX upgrade"). Before: 2026-12-21 (quieter end-to-end logs; see "Quieter end-to-end logs"). Before: 2026-12-20 (gate G6 as an end-to-end spec; see "Gate G6: an Electrobun-era data folder"). Before: 2026-12-19 (the first full end-to-end run, and WebDriver on Windows; see "The first full end-to-end run"). Before: 2026-12-16 (PR 3b, the end-to-end tests; see "PR 3b: end-to-end tests"). Before: 2026-12-16 (what is still open, and the plan for PR 3 decided with the owner; see "Next"). Before: 2026-10-28 (a project selector next to the user widget, and what is already logged on the day in the time forms). Before: 2026-10-28 (several chat windows, dragged and resized, a keyboard shortcut, and asking about a task). Before: 2026-10-28 (the assistant floats over the app instead of being a tab). Before: 2026-10-27 (the navigation bar, and an assistant that finds a model on the computer instead of asking for a key). Before: 2026-10-17 (issue #25: user menu layer, task and log tabs in windows, logging time from a task, Secret Service retry). Before: 2026-10-15, after one instance of the app, remembering the sign-in, and the task and log entry views on `claude/sharp-pascal-qbz3f6`. PR 0 and PR 1 are merged (`648fe5b`), and so are pull requests #21, #22 and #23 (PR 2, PR 2b), as `main` shows (`3baf9a8`); the rows below for them were written before that.*

**Keep this file current.** Whoever does a step updates this file in the same pull request: the status table, the
commit SHAs, anything that went differently from the plan, and what you learned about the environment. Put a decision
that changes in `plan.md`, with the reason.

## Status

| Step | State | Commits | Notes |
|---|---|---|---|
| PR 0: safety net | **done** | `de4a781` `61c9456` `20d1c9e` `32f90df` | Golden tests, mock Redmine, a PR check workflow |
| PR 1: runtime-neutral backend | **done** | `d3cb9bd` `73539b7` `7422bf2` `9a93f87` | Still ships on Electrobun; no change for users except the timeout message |
| Merge of `main` | **done** | `7340021` | `main` gained `e9f36d1` (view tabs in their own windows) while the PR was open; see "Merge with main" |
| PR 2: Tauri shell | **implemented, draft** | `27f8129` `d4be6ac` `7b7e677` `2681143` `63ee18b` and a docs commit | Branch `claude/tauri-2-shell`, pull request #21. One window only. CI gates G1 to G3 passed on the first run. Open: the hardware gates G4 to G6. SHAs are as first pushed |
| PR 2b: window layer on Tauri, and native Wayland | **implemented, draft** | `49df48e` `e1cd3f9` `30ebcf9` `c4eceaa` `4af9cbf` `773f908` `47278ab` `5300d47` and a docs commit | Pull request #22, branch `claude/tauri-window-layer`, stacked on `claude/tauri-2-shell`. Verified on a Wayland compositor (sway, headless) and, for the title-bar drop, on X11 with metacity. Open: GNOME and KDE, an NVIDIA machine, Windows, mixed-DPI monitors. See "PR 2b" below |
| Storage: the app's database, saved servers, certificate asset | **implemented** | `c8d26d9` `3b13a86` `061f2b2` `0fd5a93` and a docs commit | Branch `claude/sharp-pascal-qbz3f6`, from `main` at `3baf9a8`. After the owner's test of Windows unstable build 10. See "Storage" below |
| One instance, remember me, task and log entry views | **implemented** | `7792380` `57b6b66` `f0b593e` `6d676c4` and a docs commit | Same branch, after the owner's request of 2026-10-15. See "Single instance, remembering the sign-in, task and log entry views" below |
| Navigation bar, and setting the assistant up without typing | **implemented** | | Branch `ccr-d8f0472d-l5mxth`, after the owner's request of 2026-10-27. See "The navigation bar, and an assistant that sets itself up" below |
| The assistant floats over the app | **implemented** | | Branch `ccr-d8f0472d-l5mxth`, after the owner's request of 2026-10-28. See "The assistant as a floating panel" below |
| Several chats, dragged and resized, and a shortcut | **implemented** | | Branch `ccr-d8f0472d-l5mxth`, after the owner's request of 2026-10-28. See "Chat windows: several at once, moved and resized" below |
| What the assistant knows before it answers | **implemented** | | Branch `ccr-d8f0472d-l5mxth`, after the owner's request of 2026-10-28. See "The assistant is told what the app is showing" below |
| The obvious things the assistant was still asking for | **implemented** | | Branch `ccr-d8f0472d-l5mxth`, after the owner's screenshot of 2026-10-29. See "One server is no choice at all" below |
| PR 3a: rename `src/bun` to `src/core` | **implemented** | | Branch `claude/magical-edison-xa1bit`. One `refactor:` commit; tests (97 files, 1294) and `tsc` clean on dev and canary. `CHANNEL=stable npm test` fails before any test, because `package.json` is `1.0.0-rc.1` since the canary bump (not from the rename) |
| PR 3b: end-to-end tests in containers | **merged** (pull request #57) | | Five spec files, ten tests; all pass on Ubuntu 22.04 and Fedora 45, each under weston and mutter, and on Windows since the fix below. G5 and G6 are not in it yet. See "PR 3b: end-to-end tests" |
| WebDriver on Windows | **merged** (pull request #58) | | Branch `claude/e2e-windows-179754742824492`. The first full run failed every Windows session; the app now hands msedgedriver's settings to WebView2. See "The first full end-to-end run" |
| Gate G6: Electrobun-era data folder | **merged** (pull request #59) | | Branch `claude/e2e-g6-179780004019903`. A sixth spec file, `data-continuity`. See "Gate G6: an Electrobun-era data folder" |
| Quieter end-to-end logs | **merged** (pull request #60) | | Branch `claude/e2e-quiet-logs-179785630420594`. A seat for headless weston, and the accessibility bus on Ubuntu. See "Quieter end-to-end logs" |
| Gate G5: the MSIX upgrade | **implemented** | | Branch `claude/e2e-g5-179789722025551`. The Windows job of `e2e.yml` upgrades the published unstable package. The upgrade from Electrobun stays a manual check. See "Gate G5: the MSIX upgrade" |
| Android on Tauri, retire Capacitor | **implemented** | | Every channel builds and publishes a signed Tauri APK since 2026-10-22, and Capacitor is removed (2026-12-22). Not done: a list of device checks, and what "Android" below still marks open |
| Pacman package for Omarchy | **implemented** | | Branch `claude/pacman-179789972928028`, after the owner's request of 2026-12-22. See "The pacman package" below |

PR 0 and PR 1 were one pull request on `claude/elegant-fermi-u669ds` (pull request #20, merged as `648fe5b`). Test suite: 35 files and 233
tests before, 44 files and 356 tests (one skipped) after PR 1 alone, and 47 files and 426 tests after the merge of
`main`, which brought its own window tests.

## What was built

### PR 0: safety net, no behaviour change

- `scripts/release/__tests__/release-identity.golden.test.ts` and its snapshot pin, for every channel, the build info,
  release tags, AppImage names, update information, desktop entry, MSIX version, manifest, App Installer file and feed
  URLs. **In PR 2 only the `Executable=` line of the manifest may change in this snapshot.**
- `src/core/diagnostics/__tests__/data-dir.golden.spec.ts` and its snapshot pin the developer preview's data folder:
  layout, file contents, the exact text of `settings.json`, and the modes 0700 and 0600 (skipped on Windows).
- `scripts/dev/mock-redmine.mjs` is a dependency-free stand-in for a Redmine server; see "Recipes" below.
  `scripts/dev/__tests__/mock-redmine.test.ts` runs the real client and sign-in against it over HTTP.
- `.github/workflows/checks.yml` runs the tests, the type check and the webview build on every pull request.

### PR 1: a backend that runs anywhere

*Paths here are as of PR 1. PR 2 removed `src/core/rpc.ts` and `paths.ts`, and moved `node-data-fs.ts` to `src/core/diagnostics/__tests__/support/`.*

The backend (`src/core/`) no longer uses `node:` imports, `Buffer` or `process` in the files that must stay portable, so
PR 2 can run it inside the Tauri webview and the Android phase can reuse it.

- `src/shared/backend.ts`: `GemiBackend`, the interface the user interface calls. `redmineApi` is typed against it.
- `src/core/backend.ts`: `createBackend(platform, options)` implements it. A `BackendPlatform` supplies everything
  platform specific: `fetch`, a `DataFs`, `dataDir()`, `openUrl()` and `environment()`.
- `src/core/rpc.ts` is now a thin Electrobun adapter that supplies Bun's `fetch`, `nodeDataFs`, `dataDirFor` and
  `Utils.openExternal`, and maps each RPC request to a backend call.
- `src/core/diagnostics/fs.ts`: `DataFs`, the async file interface. `src/core/node-data-fs.ts` implements it on
  `node:fs/promises`. `DiagnosticsStore` and `DevPreview` use it; `DevPreview.open()` replaces the constructor.
- `src/core/redmine/client.ts`: an injectable `fetch` and abort signal; `RedmineMovedError` for redirects; failed
  responses release their body.
- `src/core/timeout.ts`: `withTimeout`.
- `src/core/__tests__/webview-safe.spec.ts` fails when `node:` imports, `Buffer`, `process` or `Bun` appear in
  `backend.ts`, `timeout.ts`, `redmine/` or `diagnostics/`. Code that needs them belongs next to `rpc.ts`.
- `src/core/diagnostics/__tests__/data-fs.contract.ts` is a test suite any `DataFs` must pass. It runs for `nodeDataFs`
  and for an in-memory fake. **PR 2's file-plugin adapter must run it too.**

**Behaviour changes users can see**
- A Redmine call that gets no answer fails after 30 s with "The Redmine server did not answer within 30 seconds."
  and aborts the request. The webview's RPC limit is 35 s, so this message arrives first.
- A failed write on the developer preview's flush timer no longer escapes as an uncaught error.

### Where it differs from the first plan

- The mock Redmine gained a `/sso` prefix (a redirect to a login page that is not the server), so the "gateway"
  message is tested.
- `RedmineMovedError` is thrown only for 301, 302, 303, 307 and 308. Other 3xx answers stay plain `RedmineApiError`.
  `RedmineApiError` got an optional third `message` parameter for this.
- The serial queue is `src/core/diagnostics/serial.ts` (inside `diagnostics/`, so the portability test scans it). Turning
  the preview on and off is queued with it as well, so the saved setting always matches the last request.
- An in-memory `DataFs` (`diagnostics/__tests__/support/memory-data-fs.ts`) and the contract suite were added so the
  Tauri adapter can be tested without a real webview.
- The 35 s RPC limit moved from the contract commit to the commit that applies the 30 s timeout.
- `CHANNEL=stable npm run typecheck` now passes. It failed before because `rpc.ts` used the build stub as a type;
  `backend.ts` uses `import type`.
- `CONTRIBUTING.md` got a short "The backend" section.

### Merge with main

While the pull request was open, `main` gained `e9f36d1`, "drag view tabs to reorder them or into windows of their own".
It changed the same three files as PR 1 (`src/core/rpc.ts`, `src/shared/rpc.ts`, `src/mainview/lib/api.ts`), so `main`
was merged into the branch (`7340021`) and the conflicts were resolved by combining the two changes:

- `src/core/rpc.ts`: `createRpc(windowRequests)` (one RPC per window, from `main`) is built on the single shared
  `createBackend` adapter, so every window uses the same developer preview and files.
- `src/shared/rpc.ts`: `main`'s window requests and messages stay; the request and response types come from `./backend`.
- `src/mainview/lib/api.ts` and `bridge.ts`: `redmineApi` is typed as `GemiBackend`; the 35 s request limit is applied
  in `bridge.ts`, where `main` moved the Electroview.

**This changes PR 2.** The window layer is more Electrobun-specific behaviour than the plan had counted (a second host
API, a message channel in both directions, global pointer access). `plan.md` has a "Window layer" section with what
carries over and what has to be built.

### PR 2: the Tauri shell (six commits)

1. `build(tauri): add the Tauri 2 shell`: `src-tauri/` (the crate, `tauri.conf.json` as the dev channel, one `main`
   capability and one `dev-preview-<channel>` capability per channel), `rust-toolchain.toml` (1.99.0), exact npm pins,
   `scripts/release/tauri-config.mjs` (the per-channel overlay) and `build-desktop.mjs` (`npm run build:desktop`).
   `tauri-config.test.ts` and `tauri-setup.test.ts` pin the identity, the capabilities and the version agreement.
2. `feat(mainview): run the backend in the webview through Tauri plugins`: `src/mainview/lib/tauri-platform.ts` (fetch,
   `DataFs` on the file plugin, data folder, environment), `bridge.ts` creates the backend, `api.ts` is a delegate.
   `hasWindowLayer()` was false in PR 2, so `canDetachViews()` was false. The `DataFs` contract suite runs against the adapter.
3. `build(release): package the Tauri executable`: `findAppBinary`, `AppRun` (`GDK_BACKEND` defaulted to x11; removed in PR 2b), the
   AppImage from `usr/bin/<app>`, the MSIX from `<app>.exe`. In the identity snapshot only `Executable=` changed.
4. `ci: build the desktop app with Tauri`: both build workflows, `check-linux-binary.mjs`, `check-windows-binary.mjs`,
   smoke tests, a Rust job in `checks.yml`.
5. `chore: remove Electrobun`: the Bun entry point and RPC adapter, config, scripts, `bun.lock`, `paths.ts`, the
   package. The window types moved to `src/shared/window-contract.ts`; `ViewWindows` and its tests stay.
6. `docs: describe the Tauri desktop shell`.

**Where PR 2 differs from the plan**
- Versions are one patch above the plan's: `@tauri-apps/cli 2.12.3`, `api 2.12.4`, `plugin-http 2.8.3`, `plugin-fs 2.7.1`,
  `plugin-opener 2.7.2`; crates `tauri 2.12.4`, `tauri-build 2.7.3`. All five npm packages are `devDependencies`.
- **The opener's scope is a glob, not a URL pattern** (the plan assumed the HTTP plugin's rules). `http://*` and
  `https://*` already cover ports, paths and queries. The HTTP plugin still needs `http://*:*` and `https://*:*`.
- CI caches with first-party `actions/cache@v6`, one cache per channel, not a SHA-pinned `Swatinem/rust-cache`: a
  third-party commit SHA could not be looked up from the sandbox.
- The glibc, library and Windows DLL checks are scripts with unit tests (`check-linux-binary.mjs`,
  `check-windows-binary.mjs`) instead of inline `grep` and `dumpbin` in the YAML.
- `checks.yml` gained a `rust` job (rustfmt, clippy, `cargo test --lib`) that the plan did not list.
- The Windows smoke test only requires the process to be alive after 20 s. A window-title check was left out, because
  a runner's desktop session may not report it.
- `tauriFetch` turns the plugin's string rejections into `Error`s, as `fetch` does.
- Tauri's `build.windows.staticVCRuntime` defaults to true, so no `.cargo/config.toml` with `+crt-static` is needed. The
  Windows check proves it on CI; it has not run yet.
- `bridge.ts` now has `hasDesktopBackend()` (the backend exists) and `hasWindowLayer()` (false until PR 2b). `windows.ts`
  and `ViewTabs` use the second. *PR 2b made it true in the main window and in view windows.*
- The two `electrobun-webkit-app-region-*` CSS classes in `App.svelte` and `ViewTabs.svelte` remain. They mark the drag
  region of a view window, which does not exist yet; PR 2b replaced them (`data-tauri-drag-region` on the header of a
  view window, and nothing on the button, which a drag region does not capture).
- **A mistake caught late:** the `tauri` and `build:desktop` scripts were missing from `package.json` until the CI commit
  was written, so the new workflows would have failed. They were folded into commit 1, and `tauri-setup.test.ts` now
  fails when a workflow runs an npm script that `package.json` does not define.

### PR 2b: the window layer on Tauri (stacked on PR 2)

Commits, in order: `49df48e` docs (the owner's answer), `e1cd3f9` `feat(shell): report whether the primary mouse button is
down`, `30ebcf9` `refactor(backend): let a second window use the preview that another window owns`, `c4eceaa`
`fix(windows): compare shared sessions regardless of key order`, `4af9cbf` `feat(mainview): open tabs in their own windows
on Tauri`, and a docs commit. A tab can be dragged out of the main window into a view window, and dragged back by that
window's title bar, as it could on Electrobun.

- **`ViewWindows` is unchanged.** `src/core/windows/view-windows.ts` runs in the main window's webview. It needs a
  synchronous host, and Tauri answers asynchronously, so `src/mainview/lib/tauri-windows.ts` (`TauriHost`) keeps the latest
  answers (window frames, minimized state, scale factor, the pointer, the work areas) and refreshes them before they are
  needed: when a view is detached, when the tab strip is reported, and on each step of a drag.
  All coordinates are CSS pixels (Tauri's physical pixels divided by the main window's scale factor).
- **Messages between windows** are Tauri events (`src/mainview/lib/window-transport.ts`): a request and response layer
  with correlation ids for the window requests of `src/shared/window-contract.ts`, plus the messages to a window.
  `window-layer.ts` starts the layer in the main window and gives a view window its stand-ins. `bridge.ts` chooses.
- **The developer preview has one owner, the main window.** `createBackend` takes a `preview` option, a `PreviewPort`
  (`status`, `setEnabled`, `record`, `createFeedback`). A view window's backend gets a port that sends each call to the
  main window (`PreviewRequests`), so there is one aggregation and one set of rotated files. Each window has its own
  `createBackend` and HTTP client otherwise.
- **A Rust command, `primary_button_down`** (`src-tauri/src/pointer.rs`), reads the primary mouse button, which no Tauri API
  does: on Linux through GDK (meaningful on X11 only), on Windows `GetAsyncKeyState` with the swapped-buttons setting. It is the only logic
  in the crate besides wiring. `lib.rs` also ends the app when the main window is destroyed.
- **Capabilities are split by what a window needs:** `backend.json` (windows `main` and `view-*`: `core:default`, http,
  opener), `main.json` (create a window, focus, unminimize, close) and `view-window.json` (start dragging). The preview
  folder permissions stay in `dev-preview-<channel>.json` for the main window only. `tauri-config.mjs` lists
  `backend`, `main`, `view-window`, plus `dev-preview-<channel>` where the preview exists.
- `stableJson` (`src/shared/windows.ts`) compares sessions without looking at key order (see the next list).
- `webview-safe.spec.ts` also scans `view-windows.ts`; tests for the host, the transport and the capability files were added.

**Findings that cost time, and that the next person should know**
- **A listener without a target hears every event in its webview**, whatever label the sender used with `emitTo`. Every listener
  in `window-transport.ts` passes `{ target: <its own label> }`. The test bus models this, and a mutation test shows
  that the suite fails without it.
- **Events re-serialise their payload with the keys of each object sorted.** Two windows that kept a session as JSON text and
  compared it with what they received saw their own copy as different and sent it back, forever: the Rust process reached
  2.9 GB. Found by disabling features one at a time. `stableJson` fixes it, with a regression test (a session that arrives
  with its keys reordered must not be sent back).
- **`Window.onCloseRequested` calls `destroy()` after the handler**, which needs `core:window:allow-destroy`. Without it
  the window never closes, and the X button and Alt+F4 do nothing. There is no handler now; the Rust `on_window_event` ends
  the app when the main window is destroyed.
- **Window events cross webviews.** `tauri://move` and `tauri://destroyed` reach a listener in another webview that names the
  window's label, which is how the main window follows its view windows.
- **Which window manager matters when testing the title-bar drop on X11.** openbox sends no move notifications while a window
  is dragged, so dropping a view window on the tab strip never fires (the button still works); xfwm4 needs xfconf;
  **metacity**, like GNOME's mutter, works. X11 is no longer a target (see "Wayland first").
- A click at the top edge of a window can hit the invisible resize border of another window's frame, which looked like
  "the main window will not close" in one test. Click lower in the title bar.

### Wayland first (added to PR 2b on 2026-10-15)

The owner's instruction: "For linux we need support wayland first, no x11 support expected." The first version of PR 2b needed
X11: it forced `GDK_BACKEND=x11` and followed a view window by the pointer and window positions on the screen, which
Wayland does not give an application. What was found by running the app on a Wayland compositor, and what changed:

| On native Wayland | Before | Now |
|---|---|---|
| The app starts, renders and signs in | works | works (nothing to change) |
| Drag a tab out of the strip: a view window opens | works | works; the compositor places the window (the app cannot), so it may open over the main window |
| Drag the new window by its header | did nothing | works: the drag attribute (`data-tauri-drag-region`) was on the header, which the tab strip fills, and Tauri applies it only to the element that carries it. It is on the strip now. The same should hold on X11 and Windows |
| Drop the window on the main window's tab strip by its title bar | does nothing: no screen positions, no move events | still does nothing, and cannot work. The window layer never sees the drag, so nothing attaches by mistake |
| **Drag the window's tab onto the main window's tab strip** | did not exist | **new**: a drag and drop between two windows of the app, which the system routes. The strip shows where the view would go; a drop closes the view window and puts the tab there |
| **Move to main window** | works | works |
| Closing the main window with a view window open ends the app | works | works |

What changed in the code: `AppRun` no longer sets `GDK_BACKEND`; the view window's tab carries the view id
(`application/x-gemiredmine-view`) and the main window's strip accepts only that type (ids of views that can have a window
only) and asks the window layer (`attachViewWindow`) to close that window and show the view at the dropped place; windows
are created with `dragDropEnabled` off, because Tauri's file-drop handling stops a drag between windows on Windows; and the
Linux build starts the packaged AppImage on a headless Wayland compositor (`scripts/release/smoke-test-wayland.sh`, weston, no
X server to fall back to). That script passes only when the app asks for a toplevel window itself (`xdg_toplevel.set_app_id`
in the `WAYLAND_DEBUG` log) and keeps running. The title-bar drop remains for X11 and Windows, where positions exist.
If one mechanism is preferred, the geometry path (`ViewWindows` polling, `pointer.rs`, the capabilities for it) can be
deleted later, because the tab drop needs none of it.

Notes for the next person:
- `dragover` fires on every pointer move over the strip on Wayland, with the coordinates of the target window (measured with a temporary on-screen counter).
- In the sandbox the drop indicator painted about a second after the pointer moved (software rendering); it does render.
- Native Wayland has no NVIDIA problem here (no GPU in the sandbox). WebKitGTK can show a blank window with the proprietary NVIDIA
  driver (reported for several WebKitGTK versions); `WEBKIT_DISABLE_DMABUF_RENDERER=1` is the workaround people use. It is **not** set, because it is unverified here. G4 decides.

### Storage: the app's database (2026-10-15, after the move)

The owner tested the Windows unstable build 10 and reported that **multiple windows work well**, and that the one problem was that
**nothing is kept for the next launch**. The history of the conversations with the language model will need a store too, so the owner
asked for a storage for the application now, for the configuration and for that later use.

**What was built**
- One SQLite database per channel, `gemiredmine.db`, in the channel's data folder (the folder the developer preview already uses:
  `$XDG_DATA_HOME/gemiredmine-<channel>`, `%LOCALAPPDATA%\gemiredmine-<channel>`, or `GEMIREDMINE_DATA_DIR`). Channels never share it.
- `src/core/storage/` (portable; `webview-safe.spec.ts` scans it): `SqlDatabase` (`execute`, `select`), `migrations.ts` (a list of
  versioned steps), `app-storage.ts` (`AppStorage`: the servers, and a `settings` table for configuration as JSON).
  The conversation history will be new tables in a new migration. No tables for it exist yet, because its shape is not known.
- `GemiBackend.loadSavedServers` and `saveServers`. `src/mainview/lib/persistence.ts` loads the servers when the main window starts
  (the app shows "Loading…" until then, so a returning user does not see the welcome screen) and saves them when they change.
- Tauri: `tauri-plugin-sql` 2.5.0 with only the `sqlite` feature (bundled SQLite), `@tauri-apps/plugin-sql` 2.5.0, the `storage`
  capability (windows: `main` only; `sql:allow-load`, `-select`, `-execute`), and one Rust command, `prepare_storage_dir(name)`, that makes
  the channel's folder (0700) and returns its path. The plugin does not create folders, and a stable build has no file permissions.
- The certificate: the `.cer` of canary and unstable is now attached to the build's own release (`unstable-v*`, `canary-v*`) as well as to
  `unstable-latest` and `canary-latest`. It had been marked pointer-only, so only the latter had it, although the notes of the former named it.

**Decided without the owner (change them if you disagree)**
- **The API key was not saved, nor the password.** *(Superseded the same day: the owner asked for it, see the next section.)* What the database
  holds is the server's name and address, the order, which server is active, whether the user chose to be remembered, and who signed in last
  (id, login, names), so the sign-in form starts with the user name. `ROADMAP.md` says passwords are not stored by default and PLAN.md says
  connections are stored "securely"; a key in a plain file next to the database would not be secure, which is why the key goes in the system's
  credential store and never in the database.
- **Migrations live in TypeScript, not in the plugin.** The plugin's own migrations are keyed by the exact connection string, which here
  holds a path that depends on the channel and the user. Each step must be safe to run twice, and a test runs every step twice.
- **Only the main window has the permission.** The plugin takes any path from the webview, so the permission stays off the other windows. A
  view window gets its servers from the main window, as before. The LLM history will need a decision about who owns it.
- A database from a newer app is refused (`StorageTooNewError`) and left as it is; the app runs without saving and says so on the welcome
  screen and in Settings. When the saved servers cannot be read, nothing is saved in that run, so that the empty stores do not erase them.

**Findings that cost time, and that the next person should know**
- **The plugin binds every JS number as a 64-bit float** (`as_f64`), and a JS boolean as JSON text. Whole numbers must go in INTEGER columns
  (SQLite then stores them as integers), and flags as 0 and 1. `node:sqlite`, which the tests use, binds numbers as floats as well, so the tests see what the plugin does.
- **There is no transaction across calls**: the plugin works through a pool of up to 10 connections. A manual `BEGIN` that fails would leave a
  connection in a transaction, so none is used; every step is a single statement, and `AppStorage` runs its saves one at a time.
- sqlx does not create the folder around the file. sqlx reads `?` in a connection string as the start of options and decodes `%` escapes, so
  `sqliteUrl` escapes both; checked in the real app with a folder called `we?ird%20dir`.
- The database is in WAL mode (sqlx's default), so there are `-wal` and `-shm` files next to it, and a killed app loses nothing. The files are
  created 0644 by the plugin; the folder is 0700, which is what keeps them private on Linux.
- `Cargo.lock` gained 57 crates. It lists `sqlx-mysql`, `sqlx-postgres` and `rsa` too, which are **not compiled** (only `sqlite` is enabled),
  but a scanner of the lock file will see them. No existing crate changed version.
- The unstable binary grew from 12.5 MB to 15.4 MB. A cold `CHANNEL=unstable npm run build:desktop` took 5m18s here (a second channel 2m17s);
  `cargo test --lib` 2m34s cold.
- `check-linux-binary.mjs` fails in this sandbox (Ubuntu 24.04, glibc 2.39). That is the sandbox: CI builds on ubuntu-22.04.

**Checked in the real app** (Xvfb, unstable and stable builds, mock Redmine, a private `XDG_DATA_HOME`)
- First start: the folder is 0700, the database has `user_version` 1, both tables and WAL mode. The welcome screen shows.
- Adding a server with sign-in writes one row (user id as an integer) and the active server; **no API key or password is in the database,
  the WAL or anywhere else under the data folder** (grepped for the key and the password).
- After a `SIGKILL` and a start: the dashboard asks to sign in to the server, with `alice` already in the user name field. Signing in works.
  A second server, switching the active one, and removing a server are each written, and a clean restart brings back the same order and the active one.
- A database marked `user_version` 99: the welcome screen explains that the saved data is from a newer version; adding a server in that
  state leaves the database untouched (still 99, still the old server).
- A data folder named `we?ird%20dir` through `GEMIREDMINE_DATA_DIR`: created, used, and the right folder.
- The stable build (no file permissions, no developer preview) does all of this in `gemiredmine/`.
- Tests: 59 files, 663 tests (one skipped) with the default channel and with `CHANNEL=stable`; `tsc`, `cargo fmt --check`, `cargo clippy -D warnings`
  and `cargo test --lib` (8 tests) are clean. Mutations turned tests red: a failed save no longer forcing the next save (found a test that did not
  catch it; fixed), no comparison with the newest saved state, a load applied after stopping, the old pointer-only flag of the certificate.

**CI on `0fd5a93`** (dispatched on the branch, unstable channel, build only), both green: **Build Linux AppImage** (ubuntu-22.04, 9m35s: the
glibc and library check with the bundled SQLite, the X11 and the Wayland smoke tests) and **Build Windows package** (7m48s: SQLite compiles and links
under MSVC, the dependency check, the process still alive after 20 s, the MSIX built and signed). The smoke tests only prove that the app starts, so
they do not prove that the database works on Windows.

**Not verified**
- **The database on Windows.** Whether it opens and keeps the servers, whether it survives an MSIX in-place upgrade, and where the packaged
  app's `%LOCALAPPDATA%` writes go, have to be looked at on a Windows 11 machine. Please check, after installing the next unstable build, that
  the servers are there after closing and opening the app, and after the next update.
- *(Two copies of the same channel at once, which the last save won: solved by the single instance below.)*
- A view window never opens the database (it has no permission). The real app was not driven with a view window open after this change; the window code itself is unchanged.

### Single instance, remembering the sign-in, task and log entry views (2026-10-15)

The owner's request: "We should not allow to run multiple instances of main window. Optionally we should allow multiple servers at once context
then, which is currently out of scope. Add credentials management. So if user selected to remember him (checked by default at initial server login
screen). This choice has to be respected per server creds set on login. We need to store only the user token which need to be fetched in case of
username/pass login flow. Add task details view, and log entry view."

**Single instance**
- `tauri-plugin-single-instance` 2.5.4, registered first *(since 2026-12-27 through a wrapper that tries again; see
  "A start while the last copy is quitting")*. A second start of the same channel brings the first copy's main window forward
  (unminimise, show, focus) and ends with exit code 0. The lock is the channel's identifier (a D-Bus name on Linux, a named mutex on Windows), so
  channels still run side by side. Without a D-Bus session the plugin lets the app start normally. Nothing else changed for view windows.
- **Multiple servers at once is not done** (the owner: out of scope). The tabs of a task and a log entry are bound to the server they were opened
  on, so this part does not stand in its way.

**Remember me, and the credential store**
- A **"Remember me on this computer"** box, checked by default, is on the form that adds the first server and any later one, and on the sign-in
  form of a server. The choice is kept per server (the `remember` column, migration 2) and is the starting value of that server's form next time.
  Settings has the same box for each server, which keeps or forgets the key at once.
- **Only the API key is kept**, in the system's credential store through `keyring-core` and one store crate per system: Windows Credential
  Manager (`windows-native-keyring-store`) and the Secret Service on Linux (`zbus-secret-service-keyring-store`, pure Rust, no library to install).
  Service name = the channel's identifier, user = `server:<server id>`, so channels and servers never share an entry. It is the key that signing in
  with a user name and password fetched, or the one typed into the form. **The password is never kept**, and the key is not in the database (grepped).
- Three Rust commands (`credential_save`, `credential_load`, `credential_delete`, `src-tauri/src/credentials.rs`), run on a thread of their own
  because a locked keyring waits for the user. They are open to every window, like the other commands, because every window already holds the keys in
  memory (sessions are shared); Tauri can restrict custom commands only by gating all of them, which would have bought nothing here.
- `src/mainview/lib/credentials.ts` follows the servers and keeps the store in line: the key is kept when a remembered server is signed in to, and
  forgotten on sign-out, when the choice is turned off, when the server is removed and when the server rejects it. A key read at the start signs the
  server in before the form would show ("Reading your saved sign-ins…").
- **A server that answers 401 to a key signs the user out of it**, with a notice at the sign-in form (`onUnauthorized` in the backend, `expireSignIn`):
  a key that was reset is not a dead end, and the dead key is removed from the store.
- **When the store cannot be used** the app carries on: a banner above the tabs says why and can be dismissed. Reading gives up after 30 seconds
  (the form appears, the banner says the store is slow, and the keys are used if they arrive after all); keeping or forgetting a key counts as failed
  after 30 seconds. Nothing is deleted from the store unless it is known to be there.

**Task details and log entry views**
- Selecting a task (to-do list, dashboard top tasks, calendar's Tasks) or a time entry (calendar's Logs) opens it in a tab. The task shows its facts,
  description, subtasks and relations, files, the time logged on it and its history; the log entry shows the time, day, user, activity, project, the
  task and the comment. Both link to Redmine in the browser.
- **A tab belongs to its server**: the view id is `task:<server id>:<number>` or `log:<server id>:<number>` (`lib/views.ts`), so the tab keeps working
  when another server is in use, asks for the sign-in of its own server, and closes when that server is removed. The tab's title is the task's number
  and subject once it has loaded. These tabs can be dragged into a window of their own, like the others (issue #25). A task or a log entry
  opened from a view window opens in that window, not in the main one.
- Descriptions and comments are shown **as typed**: Redmine's markup (Textile or Markdown) is not rendered and nothing in it runs. Rendering it
  safely is a separate piece of work.
- Redmine's API gives the old and new status, priority and tracker of a change as ids; the backend fetches the lists the history needs, and only
  those. Other ids (the assignee, version, category) cannot be told, so the line says "Assignee changed". The time logged is fetched on its own
  because a user may see a task and not the time others logged on it.

**Findings that cost time, and that the next person should know**
- **The dashboard card has a full-card `::after` layer** (`DashboardCard`, z-10) that makes a click anywhere open the list. A button inside the card
  is under it and never gets the click, which jsdom cannot show. The top-task buttons are `relative z-20`, with a test of the classes.
- **`secret-tool` prints to stderr.** `secret-tool search ... 2>/dev/null` shows nothing, and a script that parses it stores a key under a wrong name.
- **In a D-Bus session where the Secret Service is only "activatable" (its service file is installed, nothing answers), every call hangs.** That is
  why the timeouts exist. A session with no bus at all fails at once with "Failed to connect to address", which the banner shows.
- `pgrep -x` cannot match a name of more than 15 characters (`Gemiredmine-Unstable` has 20): use an anchored `pgrep -f '^/path/to/binary$'`.
- Tauri applies its permission check to every custom command as soon as the app defines an ACL manifest, so restricting one command means listing all.
- **The Secret Service sometimes refuses the session key** ("Client public key size is invalid"). secret-service 5.2 sends the client's public key
  without padding, so about one key in 256 (a leading zero byte) is one byte short. The store opens one connection per start, so
  `native_store()` now tries again for that error only (`retry_session`, five tries). A user saw it once after a restart (issue #25 comment, 2026-10-17).
- `libdbus` was already linked (by the window library); the credential crates added 18 crates and no system library. The unstable binary is
  16.5 MB (15.4 MB before this round, 12.5 MB before the database).

**Checked in the real app** (Linux, Xvfb, metacity for the window state, a private D-Bus session with an unlocked GNOME Keyring, the mock Redmine,
the unstable build; `docs/tauri-migration/keyring-rig/rig.sh`)
- A second start ends in 0.13 s with exit code 0; one copy is left; a minimised window is Iconic before and Normal after.
- A new server with a password sign-in: the key is in the keyring (service = identifier, user = `server:<id>`, the label `keyring:server:<id>@<identifier>`),
  the database has `remember = 1`, and the key is in no file of the data folder. After a `SIGKILL` and a start the dashboard shows at once, signed in.
- Sign out empties the keyring entry, and a task tab then asks for the sign-in of its own server. Signing in with the box unchecked leaves the keyring
  empty and `remember = 0`; after a restart the form has the box unchecked and the user name filled. The Settings box stores the key at once when
  turned on and removes it when turned off.
- A wrong key put in the keyring (as if the server had reset it): the first request gets 401, the server is signed out with the notice, the entry is removed.
- No session bus: the app starts, one copy, the banner shows "could not be reached: ... Failed to connect to address". A Secret Service that hangs:
  "Reading your saved sign-ins…" for 30 s, then the form and the banner; signing in works at once and, 30 s later, the banner says the sign-in could
  not be remembered.
- Task and log entry views from the dashboard's top task, a relation link, the calendar's log entry and its task link: facts, the overdue date in red,
  history with the names of the statuses and priorities, time logged, files, and markup shown as text.
- Tests: 67 files, 863 tests (one skipped) with the default channel and with `CHANNEL=stable`; `tsc`, `cargo fmt --check`, `cargo clippy -D warnings`
  and `cargo test --lib` (16 tests) are clean. Mutations turned tests red in `credentials.ts` (deleting what is not known to be there, overwriting a key
  that was signed in with, ignoring the choice, not forgetting a removed server) and in the plugin order (the single-instance plugin not first).

**CI on `6d676c4`** (dispatched on the branch, unstable channel, build only): **Build Linux AppImage** passed (ubuntu-22.04, 6m31s: the glibc and library
check with the new crates, the X11 and the Wayland smoke tests). **Build Windows package**: every step through the upload passed (the build 7m23s, so
`windows-native-keyring-store` and the single-instance plugin compile and link under MSVC; the executable check; the process still alive after 20 s
with nothing installed; the MSIX built and signed); only the saving of the build cache was still running when I looked. As before, the smoke tests
prove only that the app starts.

**Not verified**
- **Windows**: Credential Manager and the single-instance mutex have not run on a Windows machine, and whether the packaged (MSIX) app may use
  Credential Manager as an unpackaged one does is expected but not seen. Please check on the next unstable build: sign in with the box checked,
  close the app, open it (you should be signed in), start it twice (the second start brings the first forward), and sign out in Settings.
- **GNOME and KDE sessions**: only GNOME Keyring in a headless session was used. KDE Wallet's Secret Service, and the prompt of a locked keyring,
  were not seen. With a prompt that nobody answers, the app waits the 30 seconds and carries on.
- Wayland: the single-instance focus request is `set_focus`, which a compositor may turn into a notification instead of raising the window.
- The windows of the window layer after this change were not driven: a view window never reads or writes a credential, but a 401 seen there signs the
  server out through the shared session, which the unit tests cover and the real app did not.

### AI assistant (2026-10-27)

- The Assistant view is a chat with a model: Anthropic, Google Gemini, or any OpenAI-compatible server (OpenAI, Lemonade,
  Ollama, LM Studio). The user names the model and, for a local server, its address. The guide is `docs/ai-assistant.md`.
- The model calls the MCP endpoint's tools (`src/core/mcp/tools.ts`), so it reads Redmine the way an agent does. Its
  time entries and task changes are proposals, and they wait in the approval notice like any other: nothing is written
  without an approval.
- The request and reply formats of the three services are in `src/core/assistant/providers.ts`, the loop that runs tool
  calls in `chat.ts` (at most eight model replies per question), and the voice requests in `voice.ts`. They are portable
  and their tests need no network.
- A voice model is optional and attached in Settings. Speech goes to its speech-to-text model; replies are read aloud
  only with a text-to-speech model. Each of the chat and the voice has its own key in the credential store
  (`assistant-chat`, `assistant-voice`).
- The approval notice is shown in every view of the main window now, not only in Settings. The calendars and the to-do list
  reload after a write made in the same window, so an approved change shows at once.

Verified here: the unit tests (the formats of the three services, the tool loop, a refused key, a proposal that never reaches
Redmine directly, the voice requests, the settings rules, the view and the settings form) and the typecheck. Not verified: a
live model or voice server, the microphone in the desktop app on Linux, Windows and Android, and the multipart upload of the
recording through the Tauri HTTP plugin. Those need a run in the app with a real service.

Not done: streaming replies; a calendar in a separate window reloads only after a write in its own window; desktop
notifications for a waiting approval (the notice is in the app); Web Speech as a voice fallback without an attached model.

### The navigation bar, and an assistant that sets itself up (2026-10-27)

The owner's point: what the app is for was behind a menu, and choosing Gemini asked for an API key without ever looking
at what the machine already had.

- **`src/mainview/PrimaryNav.svelte`** is a row of the five views the app is for (`PRIMARY_VIEWS` in `lib/views.ts`:
  Dashboard, Calendar, To-do, Assistant, Settings), always in the header of the main window, above the tabs. A view opens
  in a tab as before, and the row marks the one that is showing with `aria-current="page"`. The header is two rows now
  (navigation and the user menu, then the tab strip); a view window keeps its single row with "Move to main window".
  The user menu lost its "Assistant" entry, since it has a place of its own; it keeps the server, the server context,
  "Manage servers…" and "About".
- **`src/core/assistant/discovery.ts`** asks the usual local addresses (Ollama 11434, LM Studio 1234, Lemonade or vLLM
  8000, llama.cpp or LocalAI 8080, Jan 1337, GPT4All 4891, text generation web UI 5000) for `/models`, all at once, with
  a 1.5 s limit each. Portable, so its tests need no network. `backend.findLocalModelServers()` asks any address the
  environment names first.
- **`src-tauri/src/ai_setup.rs`** is the only new Rust: `assistant_system_setup` reports the keys and addresses this
  computer already holds — `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `ANTHROPIC_API_KEY`,
  `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_API_BASE`, `OLLAMA_HOST`, then `~/.gemini/.env` and
  `~/.config/io.datasette.llm/keys.json`. It reads nothing else, writes nothing, and its parsers are unit tested
  (`cargo test --lib ai_setup`, 9 tests). `serde_json` is now a direct dependency; it was already in the tree.
  The webview reaches it through `BackendPlatform.systemAiSetup?()`, which is optional: a platform without it reports
  nothing found, and a look that fails is not an error on the screen.
- **`src/mainview/lib/on-device-ai.ts`** is the model the device carries, through the webview's Prompt API
  (`LanguageModel`, or the older `window.ai.languageModel`). On Android that is Gemini Nano through the system's AICore,
  so nothing is downloaded with the app and no key is needed. It is the provider `on-device`: no address, no key, no
  model name (`assistantSettingsProblem` skips those for it), and it is asked without the tools, so it reads no Redmine
  data. The Assistant view says so while it is chosen, and `providers.ts` throws for it rather than building a request.
- **`src/mainview/components/AssistantSettings.svelte`** starts with "What this computer offers" and searches on its own
  when it is shown: the device's model, the local servers, the keys this computer holds. Each has a button that fills the
  form in; nothing is saved until the user saves. Next to the key box: "Get a key from Google AI Studio" (through
  `backend.openAssistantKeyPage(provider)`, which takes a service name, never a link, and is checked in the backend),
  and, for a service that needs a key, a line offering the device or a running local server instead. The model box
  suggests the models of the service and of the server at that address.
- **Setup links** (`assistantSetupLink`, `assistantSetupFrom` in `src/shared/assistant.ts`):
  `gemiredmine://assistant?provider=gemini&model=…`, or the same settings in JSON, pasted under "Set this up from a
  link". The link the app hands out carries no key; a link that was given `key=…` fills the key box.

Verified here: `npm test` (89 files, 1156 tests, one skipped), `tsc`, and `cargo test --lib` (47 tests, up from 38).
Not verified, because it needs the real app: the `assistant_system_setup` command in a running shell, a real local
server being found, the Prompt API (no webview here offers it), opening the key page in the system browser, and the
clipboard for the setup link.

Not done, and worth doing next: a server on another machine of the network (mDNS or SSDP, in Rust — only this computer's
addresses are asked now); reading a setup link from a QR code (needs the camera); registering `gemiredmine://` with the
system so such a link can be clicked (the deep-link plugin); Gemini Nano through the native ML Kit GenAI API for devices
whose WebView has no built-in model.

### The assistant as a floating panel (2026-10-28)

The owner's point, with a screenshot: the assistant is one of five tabs, so asking about the task in front of you means
leaving it. It belongs over the app, like the chat windows of a web app.

- **`src/mainview/components/AssistantDock.svelte`**: a round button in the bottom right corner of every view, and a
  panel that floats over the view (`fixed bottom-0 right-4`, 22rem wide, at most 32rem high). Its title bar rolls it up
  (− or Escape) and expands it again, ↗ opens the Assistant tab, ✕ closes it back to the button. Rolled up, the panel
  keeps what was typed: the chat stays mounted and only its body is hidden.
- **`src/mainview/lib/assistant-dock.ts`** holds where it is (`closed`, `open`, `minimized`), counts the answers that
  arrived while the user was not looking (the badge on the button and in the title bar), and says where it belongs:
  `dockFits(view)` is false for `settings`, where the assistant is set up and the panel would cover the form, and for
  `assistant`, which is the same conversation at full size. `App.svelte` mounts it in the main window only.
- **`src/mainview/components/AssistantChat.svelte`** is the chat itself, taken out of `AssistantView.svelte`, with a
  `compact` prop for the panel (the conversation scrolls and follows the newest message) and an `idPrefix` so two chats
  could never share an element id. The tab and the panel show the same conversation, because it lives in
  `lib/assistant.ts`; `AssistantView.svelte` is now the heading and this component.
- The navigation bar is four views again (`PRIMARY_VIEWS`): Dashboard, Calendar, To-do, Settings. The assistant is not a
  place to go to any more.
- **A window whose recorder is only a name**: WebKitGTK has `MediaRecorder` but making one throws "The MediaRecorder is
  unsupported on this platform", which reached the user as a red alert from the browser (it is in the owner's
  screenshot). `recorder.ts` now makes the recorder inside a try, releases the microphone it had already opened, and
  throws `RecordingUnsupportedError` with the app's own sentence; the chat then stops offering **Speak** in that window
  and keeps "Read replies aloud", which needs no microphone.

Verified here: `npm test` (91 files, 1178 tests, one skipped), `tsc`, the webview build, and **the real app**, built for
the unstable channel and driven on Xvfb against the mock Redmine (see the recipe below): the button on the dashboard,
the panel over it, the panel rolled up into its title bar, and no button at all in Settings. Screenshots were taken at
each step. Not verified: the panel on Android and Windows, and a long conversation scrolling in the panel with a real
model.

Not done: a keyboard shortcut that opens the panel from anywhere; dragging or resizing it; more than one conversation
at a time (the chat windows of a web app keep several).

### Chat windows: several at once, moved and resized (2026-10-28)

The four things left over from the floating panel, all asked for at once: a keyboard shortcut, dragging and resizing,
more than one conversation, and asking about the task in front of you.

- **`src/mainview/lib/chats.ts`** is the new model: a `Chat` is a conversation with its own messages, `asking`, `error`,
  half-typed `draft` and `unread` count, and `chats` is the list of them. A chat takes its name from its first question
  (`titleFrom`), shortened for a title bar. They last while the app runs, like the single conversation before them.
- **`lib/assistant.ts`** lost its three singleton stores: `askAssistant(chatId, question)` works on one chat, so two
  chats can be waiting for an answer at the same time, and an answer for a chat the user has forgotten is dropped.
- **`lib/assistant-dock.ts`** keeps the windows: `panels` is a list of `{chatId, minimized, right, bottom, width,
  height}`, anchored by the bottom right corner. `showChat`, `minimizePanel`, `closePanel`, `movePanel` and
  `resizePanel` are the moves; `movePanel` keeps 48 px of the title bar on the screen and `resizePanel` holds the size
  between 280×240 and the app window. A fourth open window rolls up the one open longest (`MAX_OPEN_PANELS`). Closing a
  window keeps the chat, which the Assistant tab still lists. The unread count per chat is kept here too: an answer
  counts while the chat is rolled up or closed, and not while its window is open or the Assistant tab is the view.
- **`components/AssistantPanel.svelte`** is one window: the name of the chat is both the button that rolls it up and the
  handle that drags it, told apart by a 4 px threshold, as `ViewTabs` does for tabs; the grip in the top left corner
  resizes it. The drag is followed on `svelte:window`, not on the element, which is what works in WebKitGTK.
- **`components/AssistantChat.svelte`** now takes the chat it shows, and writes the half-typed question back to it, so
  the same chat in a window and in the tab is the same down to the draft.
- **`AssistantView.svelte`** is the tab: every chat on the left, the chosen one at full width, **New chat**, **Forget**
  and **Keep it floating** (which gives a chat back to a floating window).
- **Control+Shift+A** is handled in `App.svelte`: the floating chat where one belongs, the Assistant tab in Settings and
  on the Assistant tab itself.
- **`TaskDetailsView.svelte`** gained **Ask the assistant**, which starts a chat named `Task #42` with the question
  begun (`About task #42 (Fix the login): `) and opens its window beside the task.
- Two layout fixes found by running the app: the first window now starts at 80 px from the right edge (`PANEL_EDGE`), so
  it does not sit under the round button, and the `title` tooltips were removed from the controls that make a window
  disappear, because WebKitGTK leaves such a tooltip on the screen.

Verified here: `npm test` (92 files, 1217 tests, one skipped), `tsc`, the webview build, and **the real app** on Xvfb
against the mock Redmine: Control+Shift+A opened a chat, **+** opened a second beside it, a chat was dragged by its name
to the middle of the window and made bigger by its grip, and ↗ moved it into the Assistant tab with both chats listed.
Not verified: the windows on Android and Windows, and two models answering two chats at the same time with a live
service.

Not done: chats that outlive the app (nothing is written to disk), and a window dragged out of the app into a window of
its own, the way a tab can be.

### The project selector, and the day's time in the time forms (2026-10-28)

- **`src/mainview/ProjectSelector.svelte`** sits next to the user widget in the main window's header. "All projects" is the
  default, which is every project the user takes part in. The list is the projects the user is a member of on the active
  server (`listMyProjects`, which reads `/users/current.json?include=memberships`).
- **What it narrows:** the Dashboard's two cards, the Calendar and the To-do list. Their requests take `projectId`, which
  becomes Redmine's `project_id` on `time_entries.json` and `issues.json` (Redmine includes the subprojects, as it does
  by default). The assistant's prompt names the selected project, and says to count only its tasks, because its
  `list_assigned_tasks` tool still lists every project. Task and log entry tabs show one record, so they are not narrowed.
- **Where the choice lives:** `projectSelection` in `lib/store.ts`, per server id (project ids belong to one server), kept
  in `localStorage` under `gemiredmine.projects` and carried in the window session, so a detached calendar follows the
  main window. A project the user is no longer a member of is dropped when the list loads.
- **The time forms** (`components/DayTimeTotals.svelte`): the task's log form and the edit form of a log entry show what is
  already logged on the chosen day, across all projects and, when there is some, in the project the time goes to (the
  task's, or the entry's). The entry being edited is not counted. The figures reload after a write in the window.
- **The mock Redmine** lists the memberships on `include=memberships` and filters by `project_id`.

**Not verified here**
- The sandbox could not install the npm packages: the registry was refused by the egress proxy. So `npm test`,
  `npm run typecheck` and the Svelte build were **not run**; the tests were written by reading the code. Run them first.
- `include=memberships` on `/users/current.json` is not checked against a live Redmine. If a server does not list memberships,
  the selector offers only "All projects". The mock lists them.
- The selector, the detached calendar following it, and the day's totals were not driven in the desktop app.

### The assistant is told what the app is showing (2026-10-28)

The owner's screenshot: asked "how many hours have I already logged", the assistant asked back which project, then
which server, then said it could not total time across tasks at all. Two faults, one of them real.

- **The context block.** `assistantSystemPrompt` now takes an `AssistantContext` (`src/core/assistant/chat.ts`) and
  `assistantContextLines` turns it into sentences after the standing instructions: today's date with its weekday
  (`assistantToday`), the server the app is showing with the login signed in to it, the other servers by name, and the
  project the user has selected. The instructions themselves gained three lines: answer from the context rather than
  asking for it, "I" is the signed-in user and a question naming no server is about the server the app shows, and work
  "this week" and "this month" out from today. `src/mainview/lib/assistant.ts` builds the context with
  `assistantContext()` from `storeHost.servers()` and `activeProject`; no address and no API key is part of it, which a
  test pins.
- **`list_my_time`** (`src/core/mcp/tools.ts`) is the tool that was missing: the time the user logged themselves on a
  server between two days, with the total hours and the totals per project and per task, largest first. Without dates
  it covers the last 30 days ending today. `listTimeEntries` is now part of `McpApi`, so the MCP endpoint offers the
  tool to agents as well; `docs/ai-agents.md` lists it.

Verified here: `npm test` (95 files, 1260 tests, one skipped) and `tsc`. The prompt tests pin each sentence of the
context, and the tool tests pin the totals, the default range and a range that runs backwards. Not verified: a live
model answering the screenshot's question, which needs a real service and a real Redmine.

Not done: the chat started from a task does not tell the model which task it is about beyond the question it begins
with; nothing of the context is sent to the model on the device, which has no tools to use it with.

### One server is no choice at all (2026-10-29)

The context block worked — the assistant answered "yesterday" with `list_my_time` — but it still opened with "What
server are you asking about?" on an app with a single server, and then explained that it asks "in case there are
multiple servers". The owner's point: say the obvious things, or the model will not infer them.

- **The context says what there is to choose.** With one server the block now adds "It is the user's only server. There
  is nothing to choose: never ask which server a question is about."; with several, the line that names the others also
  says that a question naming none of them is about the active one.
- **Who the user is**: the active server's line carries the name from the sign-in next to the login (`signed in as
  "voleger" (Oleh Vehera)`), so "I" has a face.
- **What they are looking at**: `viewInWords` (`src/mainview/lib/assistant.ts`) turns the active view into a thing the
  model can refer to — the dashboard, the calendar of their logged time, their to-do list, or the task or log entry in
  the tab, named as the tab names it — and the block says that "this", "it" and "here" mean it. Settings and the
  assistant's own tab say nothing about the work, so they add no line.
- **The instructions** now say never to ask for what the block already says, to take the obvious reading and say in one
  clause what it took the question to mean, and to ask back only when two readings would give different answers.
  "Yesterday" was added to the dates line.
- **The context is a list of its own** under "What the app is showing right now:", one line each, rather than more
  sentences in the same paragraph: a small model follows a line it can point at.
- **The `server` argument of every tool** now reads "Leave it out and the server the app is showing is used, which is
  what a question that names no server means." The old wording ("Without it, the server the app shows is used") is what
  the model quoted back as "some of my tools require a specific server identifier".

Verified here: `npm test` (95 files, 1266 tests, one skipped) and `tsc`. The prompt tests pin the one-server sentence,
the several-servers sentence, the view line and the three instructions. Not verified: the same question against a live
model, which is what the owner's screenshot was.

### The canary chooses its version (2026-10-29)

A canary must be a release candidate (`x.y.z-rc.n`), so a run failed while `package.json` still said `1.0.0`, and the
version had to be edited, committed and pushed by hand before each run. The form now asks for the candidate:

- **The choices**: `next-rc` (the version in `package.json` with the next `rc.n`), `next-patch`, `next-minor` and
  `next-major` (the next version up, starting at `rc.1`), or `manual` with `manual_version`. GitHub's dropdown cannot
  show the computed versions, so the run's log shows the one it chose. `scripts/release/candidate.mjs` works out the
  version, and the next `rc.n` comes from the canary releases already published.
- **The `prepare` job** (`publish.mjs bump-candidate`) writes `version` into `package.json`, checks it against the canary
  policy, and commits it to the branch the run started from. A refused version pushes nothing.
- **The builds** take a `commit` input and check it out, and report it as `GITHUB_SHA`, so the release tag points at the
  pushed commit. Unstable and stable pass nothing, so they build the commit that started the run, as before.
- **`package-lock.json` is not changed.** The Android dependency image is tagged with a hash of that file, so a bump there
  would send the build to an image that has not been built.

Verified here: the candidate rules and the version writer with Node's `assert`, the `bump-candidate` command in a scratch
copy of the repository (a new `rc.n`, a refused stable version, nothing written to `GITHUB_OUTPUT` on refusal), and the
commit step against a bare remote (commit and push, then nothing to commit). Not verified: `npm test` and `tsc`, because
the package registry is refused in this sandbox, so the new tests (`candidate.test.ts`, `canary-workflow.test.ts`) have
not run; whether `npm ci` accepts a `package.json` version that differs from the lock file's root version; and a Canary
run on GitHub, which publishes a release.

## How it was verified

- All suites pass with the default channel and with `CHANNEL=stable`; `tsc` and the webview build are clean. This was
  re-run after the merge of `main`: 47 files, 426 tests.
- PR 0's golden snapshots were not touched by PR 1: the data folder comes out byte-identical through the async port.
- Every new guard test was checked by **mutation**: break the behaviour, see the test go red, restore. This found one
  test of mine with wrong arithmetic.
- **A real-app smoke test on Linux.** The Electrobun app, built from the final PR 1 commit, was run under a virtual
  display against the mock server and driven with `xdotool`:
  - sign-in as "Alice Example"; the dashboard showed 48 h logged, 117 tasks due in October and 130 assigned tasks
  - the developer preview wrote `settings.json` as `{"devPreviewEnabled": true}`, folders 0700, files 0600
  - feedback wrote its report with `token=[REDACTED]` and `Runtime: bun 1.3.13`; the prefilled issue URL reached
    `Utils.openExternal` (the sandbox has no `xdg-open`, so nothing opened)
  - signing in to the `/slow` server showed the 30-second message, and the preview log recorded it under scope
    `signIn` exactly 30.0 s after the request began
  - no errors or unhandled rejections in the app log
- **Again after the merge of `main`**, with the app built from `7340021`: the main window, now opened by `ViewWindows`,
  rendered, and signing in over `createRpc` and the backend adapter showed the same dashboard (48 h, 117 tasks due, 130
  assigned). Dragging a tab out into its own window was **not** exercised; `main`'s own tests cover it against a fake host.

**Not verified (PR 0 and PR 1)**
- Anything on Windows. The Windows build and MSIX packaging were not run in this sandbox.
- The first run of `checks.yml` is on the pull request itself.

### PR 2, in this sandbox (Ubuntu 24.04, WebKitGTK 2.52.6, Xvfb, the mock Redmine)

Built with `CHANNEL=unstable npm run build:desktop` (cold: 4m23s; one more channel afterwards: 1m42s; binary 12.5 MB; the
AppImage 5.0 MB) and driven with `xdotool`:

- Sign-in at `http://127.0.0.1:18123` shows the dashboard (48 h, 117 tasks due, 130 assigned). **This retires "the `*:*`
  scope was read, not run": a custom port works.** The window is 1024x768, titled "Gemiredmine Unstable", and
  `WM_CLASS` is `Gemiredmine-Unstable`, which matches `StartupWMClass`.
- `/moved` and `/sso` show their two messages, so `maxRedirections: 0` reaches the Redmine client. `/slow` shows the
  30-second message.
- TLS: a private CA works (through `SSL_CERT_FILE`, which only the native-roots loader reads), and an untrusted or
  self-signed certificate is refused. The message is only "error sending request for url (...)": it does not mention
  the certificate. A friendlier message is a follow-up. This retires "`rustls-tls-native-roots` finds the system certificates".
- Developer preview: with the default data folder (`$XDG_DATA_HOME/gemiredmine-unstable`, which did not exist yet) and
  with `GEMIREDMINE_DATA_DIR`, the folder is 0700 and `settings.json`, `logs/diagnostics.jsonl` and the feedback report
  are 0600. The log held the `/moved` error without the password. This retires the file scope claims.
- Feedback reports "Runtime: tauri 2.12.4 (WebKitGTK 2.52.6)". Both `target="_blank"` links (the releases page, the
  server link with a port) and the prefilled issue link reached `xdg-open` (a fake one logged them).
- The webview profile lives in `<LocalData>/com.gemiredmine.app.unstable`.
- A stable build, made after the unstable one in the same `target` folder, embeds `com.gemiredmine.app` and no
  `dev-preview-*` capability, has no preview panel, and (before the app's database, see "Storage") created no data folder. So a shared build cache does not carry one
  channel's identity into another.
- `package-linux.mjs` with the real, pinned `appimagetool` made a working AppImage; run with
  `--appimage-extract-and-run` it signed in to the mock (AppRun still set `GDK_BACKEND=x11` then).
- `rust-toolchain.toml` made rustup install 1.99.0 by itself. rustfmt and clippy (`-D warnings`) pass; `cargo test --lib` has 3 tests.
- Tests: 53 files and 540 tests (one skipped) with the default channel and with `CHANNEL=stable`; `tsc` and the webview
  build are clean. Mutations of the adapter (file modes, redirect limit, recursive `mkdir`, remove error handling), the
  HTTP scope and the workflow Rust version each turn a test red.

**Not verified**
- On Windows: installing the MSIX, the in-place upgrade from the Electrobun build, and a working window (CI only shows the process lives).
- Wayland, NVIDIA, other distributions, and whether the content security policy logs violations (nothing looked broken, but
  the console was not read).

### PR 2b, first pass, in this sandbox (Xvfb :98, metacity, GDK_BACKEND=x11, the mock Redmine; before the move to Wayland first)

The unstable build of the final tree, driven with `xdotool`:

- Dragging the To-do tab out of the strip opens a view window under the pointer. It is titled "To-do - Gemiredmine Unstable",
  loaded its 130 tasks (so it has its own working backend and received the session), and has the **Move to main window** button.
- Dropping the view window by its title bar on the main window's tab strip puts the tab back at the pointer's place and makes
  it active, and closes the view window. Detaching again afterwards works.
- **Move to main window** works. Closing a view window with its X works, and the same view can be opened again.
- The main window's X button and Alt+F4 end the app, with and without a view window open (the process is gone).
- From a view window, turning the developer preview on reached the main window's backend and wrote `settings.json`
  (folder 0700, file 0600).
- Idle CPU is 0 once `stableJson` is in; before it, two windows ping-ponged the session.
- Tests: 55 files, 575 tests (one skipped), `tsc` clean, `cargo test --lib` 4 tests. Removing the event targets from the
  transport, or comparing sessions with plain `JSON.stringify` again, each turns a test red.

### PR 2b, on a Wayland compositor in this sandbox

Headless sway 1.9 (wlroots, software rendering) with a virtual pointer and `wtype`, `DISPLAY` unset, the unstable build run
without `GDK_BACKEND` (`docs/tauri-migration/wayland-rig/`, see "Recipes"). Verified: the app starts natively (`app_id`
`Gemiredmine-Unstable`), signs in and shows the dashboard; dragging the To-do tab out opens its window; dragging that window
by the empty part of its tab strip moves it; dragging the window's tab onto the main window's strip shows the drop indicator,
closes the view window and puts the tab back where it was dropped; **Move to main window** works; and closing the main window
with a view window open ends the app. `scripts/release/smoke-test-wayland.sh` passes against the built app (the window opens
after about a second) and fails, as it should, for a command that exits at once, one that opens no window, and the app on X11
with no X server. Unit tests: the drop target, the accepted data, the `attachViewWindow` request and the config; three mutations
(no `preventDefault` on `dragover`, no check of the dropped view id, no check of the drag type) each turn a test red.

**CI on `731f4fd` (pull request #22), all green:** Checks (including the `rust` job), **Build Linux AppImage** (unstable, on
`ubuntu-22.04`) and **Build Windows package** (unstable, self-signed). In the Linux job the new step "Smoke test the AppImage on
Wayland" ran `smoke-test-wayland.sh` against the packaged AppImage with weston 9: "The app opened a window after about 1 seconds",
then "The app is still running", so the weston 9 options (`--backend=headless-backend.so`, `--use-pixman`) work. The Linux job took
5 minutes and the Windows job 4 with a warm cache.

**Not verified (PR 2b)**
- **Windows**: the pointer command (`GetAsyncKeyState`), window creation, dragging and dropping there, and the tab drop (WebView2
  with `dragDropEnabled` off). The Windows build workflow on `773f908` compiled the pointer command, passed the launch smoke
  test and signed the MSIX, so it builds; it has not been run by a person.
- **GNOME and KDE Wayland sessions, and an NVIDIA machine.** sway is not mutter: GTK draws its own title bar on GNOME, and
  placement of new windows differs. G4 covers them.
- **Monitors with different scale factors**: placement uses the main window's scale factor for every window.
- Several view windows open at once, and the feedback form from a view window, were not exercised in the real app.

### PR 2, first CI run (pull request #21, head `9acc3c5`)

All green on the first attempt:

- **Checks** (the pull request run): the original job and the new `rust` job (rustfmt, clippy, `cargo test --lib`; the lint
  step took 2.5 minutes and the tests 3 minutes on a cold cache).
- **Build Linux AppImage**, unstable, dispatched on the branch (gate G2): tests, type check, `check-linux-binary.mjs` (so the
  executable needs no glibc newer than 2.35 on the `ubuntu-22.04` runner, finds all its libraries and links no tray library),
  packaging, and the `xvfb` smoke test (the AppImage was still running at 20 s). Cold build step 7m32s, whole job 10m08s;
  the cache saved is 503 MB for one channel.
- **Build Windows package**, unstable, self-signed, dispatched on the branch (gate G3): `npm ci` installed the Windows CLI
  package, `check-windows-binary.mjs` found `dumpbin` and no VC runtime or WebView2 loader DLL among the dependencies,
  the executable was still running after 20 s on the runner, and the MSIX was built and signed. Cold build step 12m01s, and
  the whole job 14m36s. Both are far below the 60 and 75 minute limits.
- The **Unstable run #8** that the merge of pull request #20 triggered (`648fe5b`, the first Windows build of PR 0 and PR 1) succeeded.

This does **not** show that the MSIX installs, upgrades in place from the Electrobun build, or opens a window that works on a
clean Windows 11. That is gate G5. A runner has WebView2 and a desktop session, and it shows only that the process lives.

**Things noticed, not changed**
- Developer preview events wait up to 60 s for the flush timer, and nothing flushes on exit (`dispose()` has no caller),
  so the last minute of events is lost when the app closes. This was already true on Electrobun.
- A connection error reads "error sending request for url (...)", which names neither the cause nor the certificate.

## Next: PR 3, decided with the owner (2026-12-16)

**Where `main` stands** (`a6a4dc8`): PR 2 and PR 2b are merged; canary `1.0.0-rc.1` was cut on 2026-10-29
(`e90f745`); since then only the to-do list's project filter (`a6a4dc8`) and a test fix (`29986d5`) landed.
Still open from this plan: the hardware gates G4 to G6 were never run by a person; the Android items marked
"not done" below (cleartext, icons, retiring Capacitor, nothing run on a device); and PR 3.

**The owner chose PR 3 next**, and to run the platform checks in containers instead of by hand. Decisions:

1. **Two pull requests: the rename first (PR 3a), then the tests (PR 3b)**, so the tests are written against
   the final paths and the rename is reviewed on its own.
2. **PR 3a:** `git mv src/bun src/core`, one `refactor:` commit; update the imports, `webview-safe.spec.ts`,
   `scripts/release/write-build-info.mjs`, code comments, `CLAUDE.md`, `CONTRIBUTING.md` and the paths in
   `docs/`. No alias for the old path. Merge it while no other open PR touches `src/bun`.
3. **Driver: `tauri-driver` + WebdriverIO against the built app** (WebKitWebDriver on Linux, msedgedriver on
   Windows). Not Playwright against the bare webview: the untested risk is in the shell and the platform.
4. **Environments.** Linux: containers for Ubuntu 22.04 and Fedora, each run under weston and under mutter
   (`--headless`), with WebKitWebDriver, a D-Bus session with an unlocked keyring and the mock Redmine.
   Windows: a `windows-latest` runner with msedgedriver (a Windows container cannot show a WebView2 window).
   An NVIDIA machine stays a manual check (no GPU on the runners).
5. **Images:** `docker/e2e/<distro>.Dockerfile`, built by `build-images.yml` and pushed to GHCR with tags from
   the hash of their inputs, as the Android image is; `scripts/e2e/run.sh <distro> <compositor>` runs the same
   thing on a developer's machine with Docker.
6. **When:** one configuration (Ubuntu 22.04 + weston) on every pull request in `checks.yml`; the full matrix,
   Windows included, in `weekly-tests.yml`, and required before a canary run.
7. **The first suite**, one spec file each: sign-in against the mock (the dashboard figures, `/moved`, `/slow`);
   a restart (servers from the database, "Remember me" through the keyring); a second start brings the first
   forward; task and log entry tabs; detaching a tab and **Move to main window**. A tab dropped between windows
   stays a unit test and a manual check (WebDriver cannot drag across windows on Wayland).
8. **Gates.** G6 becomes a fixture: an Electrobun-era data folder that the suite copies in, checked on Linux
   and Windows. G5: the Windows runner upgrades the MSIX from the previous published Tauri build, and the
   upgrade from Electrobun is checked once by hand before the first stable release. G4 is covered by the
   container matrix, except NVIDIA.

## PR 3b: end-to-end tests (2026-12-16)

The tests drive the built app through `tauri-driver` and WebdriverIO 10. On Linux they run in containers, on native
Wayland, with no X server. How to run them is under "Recipes", "End-to-end tests".

**What was built**
- **`docker/e2e/ubuntu-22.04.Dockerfile`:**
  - The build dependencies, `webkit2gtk-driver` (WebKitWebDriver), weston 9 and mutter 42, GNOME Keyring and D-Bus.
  - Node 24 from the official image.
  - Rust 1.99.0 and `tauri-driver` 2.2.0.
  - The app is built here, so the binary has the release build's glibc floor.
- **`docker/e2e/fedora.Dockerfile`** only runs that binary:
  - Fedora 45, with WebKitGTK 2.54, weston 15 and mutter 51.
  - `tauri-driver` is built in a stage of its own.
- **The scripts:**
  - **`scripts/e2e/run.sh build | test <distro> <compositor> | all ...`** starts the container.
  - **`scripts/e2e/in-container.sh`** starts D-Bus, an unlocked keyring with a folder of its own, the compositor
    (`weston --backend=headless-backend.so` or `mutter --headless --wayland --no-x11 --virtual-monitor`) and
    WebdriverIO, with `GDK_BACKEND=wayland` and no `DISPLAY`.
  - **`scripts/e2e/image.sh <distro>`** pulls the published image, or builds it under the same tag when it isn't
    published yet.
  - **`.e2e/`** (ignored) holds what a run keeps: the Linux `node_modules`, the cargo registry, the build, and the
    logs with a screenshot of each failed test. The host's own `node_modules` and `src-tauri/target` are not touched.
- **`e2e/wdio.conf.ts`** starts:
  - one mock Redmine per run (`/slow` at 31 s);
  - one `tauri-driver` per spec file, so each spec starts the app with a data folder of its own (`XDG_DATA_HOME`
    and `GEMIREDMINE_DATA_DIR`, `e2e/support/env.ts`). A restart inside a spec (`reloadSession`) keeps the folder.
- **The specs:**
  - `sign-in`: the welcome screen, the 301 message, the 30-second message, a password sign-in and the dashboard
    (130 tasks).
  - `restart`: the dashboard comes back after a restart without a sign-in form, from the database and the keyring.
  - `single-instance`: a second start exits with 0 and the first copy keeps its one window.
  - `quitting-instance` (Linux, since 2026-12-27): a start whose hand-over the last copy never answers opens the app.
  - `detail-tabs`: a task from the dashboard and a log entry from the calendar open in tabs.
  - `view-window`: a tab dragged out of the main window opens `view-todo`, and dropped back it closes that window
    and returns as a tab.
- **The workflows:**
  - **`checks.yml`** gains `e2e`: Ubuntu 22.04 + weston on every pull request.
  - **`e2e.yml`** (reusable) builds once in the Ubuntu image, runs the four Linux configurations as a matrix, and
    runs the suite on `windows-latest` with the msedgedriver that matches the runner's WebView2
    (`scripts/e2e/windows-driver.ps1`).
  - **`weekly-tests.yml`** calls `e2e.yml`.
  - **`canary.yml`** calls it on the pushed commit, and `publish` waits for it.
  - **`build-images.yml`** publishes both images, tagged by the hash of their Dockerfiles
    (`scripts/release/image-tags.sh e2e`).
- **`scripts/e2e/__tests__/e2e-setup.test.ts`** pins the pieces together: the Rust and `tauri-driver` versions, the
  image variables, the spec list, the exact WebdriverIO pins and the matrix.

**Where it differs from the plan**
- **Only the main window can be driven.** wry gives WebKit's automation session the first webview alone
  (`register_automation` in wry 0.57). So `view-window` acts in the main window and reads all window labels from
  Tauri (`plugin:window|get_all_windows`).
- **The view goes back by the tab drop, not by Move to main window.** That button is in the view window, which
  can't be driven. The plan said the opposite; the button stays a manual check.
- **Two gestures are sent as DOM events,** because WebDriver can't make them: the pointer leaving the window with a
  tab (WebDriver refuses to move outside the viewport), and the drop from another window. What follows each event
  is the app's own code and real windows.
- **Gates G5 (MSIX upgrade) and G6 (Electrobun-era data folder) are not in this pull request.** They are the next
  step.

**Findings that cost time**
- **Fedora has WebKitWebDriver only in `webkitgtk6.0` (GTK 4).** It drives the app's WebKitGTK 4.1 of the same
  release without trouble: the remote inspector protocol doesn't depend on GTK.
- **`gnome-keyring-daemon` aborts in a container when it runs as root** ("error dropping process capabilities").
  It can't drop root's capabilities there. `in-container.sh` starts it through `setpriv` with none, only as root;
  CI runs as the runner's user. It also needs a writable data folder, or it never creates the "login" collection.
- **D-Bus refuses to start for a user missing from `/etc/passwd`,** which is the case for CI's uid. The images make
  the file writable, and `in-container.sh` adds the user.
- **Fedora's Node 22 crashes (segfault) under WebdriverIO 10.** Both images use Node 24 from the official image.
- **Tab text includes the ✕ of the close control.** Specs read a tab's title without its `aria-hidden` children.
- **WebdriverIO 10 rejects a selector that matches several elements** (`StrictSelectorError`), and `*=text` matches
  the page's root. `textOnScreen()` uses an XPath on the element's own text.
- **Behind a proxy that inspects TLS** (this sandbox), build the images with
  `--network host --secret id=extra_ca,src=<ca.pem> --build-arg HTTPS_PROXY=...`. Run them with
  `E2E_DOCKER_ARGS="--network host -e HTTPS_PROXY -e https_proxy -e npm_config_https_proxy -e NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt"`.
- **`tauri-driver` listens before the native driver does** (2026-12-24). It starts WebKitWebDriver or msedgedriver on
  `--native-port` and does not wait for it, so in a cold container the first `POST /session` failed with
  `UND_ERR_SOCKET`. `wdio.conf.ts` now sets both ports, waits until both are free again after the previous spec, and
  waits for both drivers before the session. WebdriverIO only logs an error thrown in `beforeSession` and goes on, so
  after a timed-out wait look for the message above the failed session.
- Adding WebdriverIO changed `package-lock.json`, so the Android dependency image gets a new tag and is rebuilt on
  `main`.

**Verified here**
- `scripts/e2e/run.sh` with the images built locally:
  - all ten tests pass on Ubuntu 22.04 + weston, Ubuntu 22.04 + mutter, Fedora 45 + weston and Fedora 45 + mutter;
  - about 45 s per run, after a 5m20s cold build of the app;
  - Ubuntu 22.04 + weston also passes as uid 1001 in a copy of the repository, as on the runner.
- **Mutation:** without the keyring, `restart` fails.
- **Mutation:** a mismatched `tauri-driver` version fails `e2e-setup.test.ts`.
- `npm test` (98 files, 1302 tests) and `npm run typecheck` (which now covers `e2e/` too).

**Not verified**
- ~~**The Windows job** has never run.~~ It has; see "The first full end-to-end run".
- **Any of the new workflows on GitHub:** the GHCR login and pull, building an image inside a job, the caches, and
  the canary's wait. *Since then: pull request #57's `e2e` check built the image and passed, `build-images.yml`
  published both images on `main`, and `e2e.yml` ran in full. The canary's wait has not run.*
- **`image.sh`'s fallback that builds an image** was not run here; the images were built by hand.

## Gate G5: the MSIX upgrade (2026-12-22)

The Windows job of `e2e.yml` now ends with an upgrade in place, after the suite of the unpackaged app. It runs weekly
and before a canary, not on pull requests.

**What was built**
- **`scripts/e2e/windows-upgrade.ps1`** trusts the published certificate, installs the published unstable build from
  its real `.appinstaller` file, and packages this build (`package-windows.mjs`) as the next build number.
- **`e2e/wdio.upgrade.conf.ts`** runs two spec files as one story. `upgrade/before.spec.ts` signs in to the published
  build, turns the developer preview on and writes a log entry. The app is closed, the new package installed over it,
  and the app started again. `upgrade/after.spec.ts` checks that the running executable is the new version's, that the
  dashboard opens without a sign-in, that the preview is on, and that its log entry is there.
- **Signing:** the job has no signing secrets and needs none. Windows accepts an upgrade by package name and
  publisher, with a trusted certificate. A certificate made on the runner has the published package's publisher as its
  subject.
- **Driving a packaged app:** Windows starts it, so tauri-driver cannot, and it would not get tauri-driver's
  environment. The variables that `automation.rs` reads are set for the runner's user, with a fixed debugging port, and
  msedgedriver attaches to the running app (`debuggerAddress`). A published build from before pull request #58 cannot
  be driven this way.
- Both scripts refuse to run without `CI=true`: they trust a certificate and delete the app's data.

**Verified**
- `e2e.yml` on the branch: all six jobs pass. The upgrade went from the published 1.0.0.46 to 1.0.0.47, six of six
  tests, 15 s for the two spec files.

**Findings**
- **Where the data lands (the plan asked).** Windows redirects the packaged app's folder: the app names
  `%LOCALAPPDATA%\gemiredmine-unstable`, the files are in
  `%LOCALAPPDATA%\Packages\<package family>\LocalCache\Local\gemiredmine-unstable`. The file plugin's scope check
  works with it. About showed the first path, which a user does not find in Explorer. **Fixed after pull request #61:**
  the Rust command `shown_data_dir` asks Windows for the real path, for About and for the feedback report's path; file
  access keeps the first path. `upgrade/after.spec.ts` checks it.

**Not covered**
- The upgrade from an Electrobun install: once by hand, before the first stable release.
- The package signed with the release certificate, and Windows fetching an update from the feed by itself. The first
  package comes from the feed; the second is installed from a file.
- Windows 11 itself: the runner is Windows Server.
- The window layer on Windows (dragging a tab between windows) and the rest of the manual checklist.

## Gate G6: an Electrobun-era data folder (2026-12-20)

G6 (`plan.md`, "Gates") is now the end-to-end spec `e2e/specs/data-continuity.spec.ts`, on every configuration the suite
runs: the pull request check, the Linux matrix and Windows.

**What was built**
- **`e2e/support/electrobun-folder.ts`** writes the developer preview folder that an Electrobun build of the unstable
  channel left: `settings.json` with the preview on; `logs/diagnostics.jsonl`, `.1` and `.2`, each just under the
  512 KiB at which the store rotates, so the next write rotates them; twelve `feedback/feedback-*.md` reports whose
  Runtime line names Bun; folders 0700 and files 0600. The formats are those the golden snapshot
  (`data-dir.golden.spec.ts`) pins. It is generated, the same on every run, rather than committed: 1.5 MB of logs.
- **Where it goes:** where a user's copy would be, found by the app's default lookup, **without
  `GEMIREDMINE_DATA_DIR`**: `$XDG_DATA_HOME/gemiredmine-unstable` on Linux (the spec's own `XDG_DATA_HOME`), and
  `%LOCALAPPDATA%\gemiredmine-unstable` on a Windows CI runner. On a developer's Windows computer the spec keeps the
  variable, so it never replaces their folder (`e2e/support/env.ts`). `wdio.conf.ts` writes it before the app starts.
- **The spec** signs in (a fresh database: Electrobun kept servers in memory), opens About and checks that:
  - the preview is on, and its folder is that one;
  - "Stored log" is the size of the three files (the panel's own format, `1535.8 KB`), so `logBytes` matches;
  - after an uncaught webview error and turning the preview off (which writes the entry), the files moved along by
    one: `.2` holds the old `.1`, `.1` the old current file, and the current file the new entry; still three files;
  - the twelve reports are there, byte for byte;
  - the setting survives a restart.
- **`scripts/e2e/__tests__/electrobun-folder.test.ts`** ties the folder to the app: the rotation size is
  `DEFAULT_ROTATION`'s, the folder name is the unstable channel's (`channels.mjs`), and the app's own
  `DiagnosticsStore` counts the files and rotates them on its next write.
- The root `tsconfig.json` now checks the plain Node helpers of `e2e/support`, so that unit test can import them;
  the WebdriverIO files stay in `e2e/tsconfig.json`.

**Where it differs from the plan**
- The folder is a faithful copy of the format, not one taken from a real Electrobun install. What makes it
  Electrobun's is the format, which the golden snapshot has held unchanged since PR 0. The upgrade of a real install
  from Electrobun stays the one manual check before the first stable release (G5).
- The MSIX case, where Windows may redirect `%LOCALAPPDATA%` for a packaged app, is G5's: the suite runs the
  unpackaged executable.

**Verified**
- Here: Ubuntu 22.04 under weston and under mutter, six spec files, fifteen tests, all pass.
- `e2e.yml` on the branch: all six jobs pass. On Windows the spec finds the folder in `%LOCALAPPDATA%`.
- **Mutation:** with the folder written under another channel's name, four of the five G6 tests fail.
- `npm test` (99 files) and `npm run typecheck`.

**Findings**
- **On Windows the marker error first never reached the log.** The spec threw it from WebDriver's script; WebView2
  can hide such an error's message ("Script error."), WebKitGTK does not. The spec now sends the `error` event
  itself, and Windows passes.
- **Once, `restart` waited more than 20 s for the welcome screen on Windows** (it appeared later, as the screenshot
  showed). The next run took 4 s. Nothing in this change touches it; not explained. If it comes back, look at the
  start-up path before raising the timeout.

## The first full end-to-end run, and WebDriver on Windows (2026-12-19)

`e2e.yml`, started by hand on `main` after pull request #57: the four Linux configurations passed, and **every Windows
session failed** after 60 s with "session not created: DevToolsActivePort file doesn't exist". msedgedriver matched the
runner's WebView2 (158.0.4370.61), and the app did start (each spec wrote its database).

**Cause.** msedgedriver hands WebView2 its debugging port (`--remote-debugging-port=0`) in
`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` and its data folder in `WEBVIEW2_USER_DATA_FOLDER`. wry always passes browser
arguments of its own, and WebView2 then ignores the variable's: the port never opens. Other Tauri projects report the
same on GitHub's Windows runners (actions/runner-images#14738). The data folder variable was honoured: no `EBWebView`
folder appeared under `%LOCALAPPDATA%`.

**Fix** (`src-tauri/src/automation.rs`):
- The main window has `create: false` in the configuration (`tauri.conf.json`, `tauri-config.mjs`), and `setup` opens
  it from that entry (`create_main_window`).
- On Windows, when `TAURI_WEBVIEW_AUTOMATION=true` (tauri-driver sets it), the app reads both variables at start,
  **removes them from its environment**, and gives them to the main window through `additional_browser_args` and
  `data_directory`. Without the variable nothing changes.
- Removing them matters: with only the first step, the view window opened in msedgedriver's data folder with the app's
  own arguments, and WebView2 refuses a second set of arguments for a folder in use. `view-window` failed on Windows.
  View windows now keep Tauri's defaults and their own data folder; only the main window is driven anyway.
- The Windows job writes a verbose msedgedriver log to its artifact (`msedgedriver.log`, through a `.cmd` wrapper) and,
  on failure, lists where WebView2 kept its data.

**Verified**
- `e2e.yml` on the branch: all six jobs pass; Windows runs ten of ten tests in about a minute.
- Ubuntu 22.04 + weston here, `npm test` (98 files, 1302 tests), the crate's tests (50, with three for
  `automation.rs`) and clippy in the Ubuntu image. The Windows-only lines compile only on the runner.

**Not verified**
- The released app is unchanged in behaviour, as far as tests show: the main window now comes from `setup` instead of
  Tauri's own start-up. The Windows and Linux smoke tests of the build workflows did not run on this branch.

## Decisions before stable (2026-12-23)

- **The licence is MIT** (`LICENSE`); it was ISC, in `package.json` only. Builds published before stay under ISC.
- **No manual upgrade from an Electrobun build.** The owner dropped this check, the open part of gate G5, as irrelevant.
- **The NVIDIA check of gate G4 is left to the community's reports.** It does not block stable.
- **Third-party licence texts are in the app**, on the About screen, for every platform. `npm run licenses` writes
  `src/mainview/third-party-licenses.json` from the crates that the three release targets link and the npm packages that
  Vite bundles. A test fails when `Cargo.lock` changed since, and a build fails when it bundles an npm package that is
  not listed. The Android libraries (AndroidX, Material, Kotlin) are one entry, written by hand and not read from Gradle.

## The pacman package, for Arch and Omarchy (2026-12-22)

The owner asked for Omarchy support and chose pacman over the Flatpak: Omarchy installs and updates software with pacman
and the AUR. The Flatpak stays for other systems.

- **What it is.** `scripts/release/arch-package.mjs` writes the PKGBUILD, and `package-arch.mjs` runs `makepkg` and
  `namcap` in the Arch image (`docker/e2e/arch.Dockerfile`, from Arch's own image on GHCR). `scripts/e2e/run.sh package`
  does it, installs the result and checks that a window opens. `build-arch.yml` is part of all three releases, so a failed
  Arch build stops a release, as the other platforms do.
- **Built on Ubuntu 22.04, packed on Arch.** Omarchy's mirror runs up to a month behind Arch's.
- **The WebKit risk.** The Flatpak went back to GNOME 50 because GNOME 51's WebKit rendered no page on the Radeon 890M host.
  This package uses the system's WebKit. The owner opened a page in Epiphany (`webkitgtk-6.0` 2.54.3) on Omarchy, and it
  showed. Which GPU that machine has is not recorded, and the app itself has not been tried there.
- **On Omarchy:** the owner installed the package and reported that it works as expected (2026-12-23).
- **Not done:** the AUR package `gemiredmine-bin`, which waits for a stable release and the owner's AUR account. The licence file
  that Arch asks for is in the package since 2026-12-23.

**Verified here:** the package installs on current Arch (WebKitGTK 2.54.5, weston 16, mutter 51) and the installed app passes
all 15 end-to-end tests under weston and under mutter, the second as a normal user, as CI runs. Ubuntu 22.04 with weston
still passes. An unstable and a canary package were made, installed and started. The workflows have not run yet.

## Quieter end-to-end logs (2026-12-21)

The weston jobs logged about 2,600 lines of `gdk_seat_get_keyboard: assertion 'GDK_IS_SEAT (seat)' failed` each, and
the Ubuntu jobs 8 of `AT-SPI: Error retrieving accessibility bus address: ... org.a11y.Bus`. Neither failed a test.
The two are unrelated:

- **The seat.** weston's headless backend creates no seat, and GTK asks the default seat for its keyboard on every
  key event and focus change. mutter's headless mode has a seat, so its jobs had none of these lines. Neither weston 9
  (Ubuntu) nor weston 15 (Fedora) has an option for one. Both images now build a small weston module,
  `/usr/local/lib/e2e/e2e-seat.so`, that adds a seat with a keyboard and a pointer; `in-container.sh` loads it with
  `--modules`. Its C source is in both Dockerfiles, and `e2e-setup.test.ts` checks that the two copies agree. It uses
  `weston_seat_init*`, which libweston exports but declares only in an internal header. `weston_seat_init_pointer`
  returns `void` in weston 9 and `int` later, so its result is not read: reading it in weston 9 failed the module at
  random and weston exited.
- **AT-SPI.** The Ubuntu image had the accessibility bridge (`libatk-bridge`) but not the bus it talks to
  (`at-spi2-core`, which provides `org.a11y.Bus`). The Fedora image already had it. The Ubuntu image installs it now.

**Verified here:** the five spec files of `main` pass in all four Linux configurations, with no line of either kind.

## A start while the last copy is quitting (2026-12-27)

On Linux a start could end in a panic (`PluginInitialization("single-instance", "failed to forward arguments to the
running instance: ...NoReply...")`). The plugin found the last copy's D-Bus name and called it, and that copy left the
bus before it answered. `restart.spec.ts` ran into it once, because WebDriver ends the app and starts it again at once.

- **The plugin does not handle it.** 2.5.5, the latest 2.x, forwards the same way as 2.5.4: one call, and an error when
  it fails. Up to 2.5.3 the second copy ended with exit code 0 instead, and no window opened. So the version stays.
- **`src-tauri/src/single_instance.rs`** wraps the plugin and tries again, every 100 ms and 20 times at most. The name
  is free once the last copy is gone, so the next attempt makes this copy the running one. The wrapper is a plugin
  itself, so it is still the first, and a second copy still ends before it opens anything.
- **`quitting-instance.spec.ts`** makes the race certain, on a D-Bus session of its own: it stops the last copy
  (SIGSTOP), starts the next, waits until `dbus-monitor` shows the call, and kills the last copy.
- **What is left:** a copy that answers and then goes still ends the second start with exit code 0 and no window. When
  the window is closed normally that takes about 15 ms. Releasing the name when the main window is destroyed did not
  make it measurably shorter.

**Verified here** (Ubuntu 22.04, weston): the spec fails on the build before the change, with that panic, and passes
after it. Killing a copy 40 to 100 ms after the next start, for a minute: 15 of 134 starts panicked before, 0 of
130 after. All ten spec files pass.

## The webview's storage in the Windows tests (2026-12-29)

The weekly run of 2026-12-28 failed on Windows in `layout-choice`: after the restart the app showed Plain, not the chosen
Workbench. It was the first Windows run of that spec, because a pull request runs one Linux configuration only.

**Cause: the test setup.** The layout is kept in local storage. Without a `userDataFolder`, msedgedriver gives each
session a temporary WebView2 folder and deletes it at the end, so the restart began with empty storage. The app's database
is in another folder and was kept.

**Fix** (`e2e/wdio.conf.ts`): on Windows each spec passes `webviewOptions.userDataFolder`, a folder below its own data
folder, and keeps it over a restart. On Linux `XDG_DATA_HOME` already did this.

## Plugins and activity tracking (2026-12-30)

A proof of concept, described in [`../plugins.md`](../plugins.md). For the shell it adds:

- `src-tauri/src/input_activity.rs` and three commands. It uses `wayland-client` and `wayland-protocols`, which are new, and
  `zbus`, which the keyring store brought already.
- `--talk-name=org.gnome.Mutter.IdleMonitor` in the Flatpak, because GNOME has no Wayland protocol for this.
- `e2e/specs/plugins.spec.ts`. Weston cannot say whether there is input, so there the spec checks that the switch is off with
  the reason; under mutter and on Windows it records and sends.

Measured by hand with a pointer that moved for four of eight seconds: the current Sway in Arch Linux (protocol version 2) and
headless mutter 46 both gave 4 active seconds of 8, and 0 of 8 without input. Not tried yet: Windows, the installed Flatpak
on GNOME, KDE Plasma and Hyprland.

## The timer in the end-to-end tests (2026-12-30)

The task timer is described in [`../themes.md`](../themes.md), "The timer". `e2e/specs/timer.spec.ts` starts one, restarts
the app and logs its time, and starts another from the bar. Like the layout it is kept in local storage, so on Windows it needs the folder above.

## Before: land PR 2, then PR 2b (done)

1. ~~Check the Unstable run that the merge of PR 0 and PR 1 triggered.~~ It succeeded (run #8).
2. ~~Open the draft pull request and dispatch the two build workflows.~~ Done: pull request #21; gates G1 to G3 passed.
3. ~~PR 2b: the window layer.~~ Implemented on `claude/tauri-window-layer`, stacked on PR 2 (see "PR 2b" above).
   Dispatch the Linux and Windows build workflows on it. The Windows one compiles the pointer command for the first time.
4. Hardware gates G4 (Linux checklist **on Wayland: GNOME, an NVIDIA machine, KDE if available; X11 is not a target**), G5
   (Windows 11 on a clean VM, upgrade in place from the Electrobun build) and G6 (data continuity) need a person; see `plan.md`.
   Record the SHA of the last Electrobun commit (`648fe5b`) in the pull request. **G4 and G5 now also cover the window layer:**
   drag a tab out, drag the new window's **tab** back onto the main window's tabs (G5 also by its title bar), use **Move to
   main window**, close the main window with a view window open, and turn the preview on from a view window.
5. **Merge order.** Merge #21 (PR 2) first, with a merge commit, because this file names commits by SHA. The owner allows
   shipping between PR 2 and PR 2b, so #21 does not have to wait for PR 2b, but then Unstable users lose dragging tabs into
   windows until PR 2b merges. Merge PR 2b second, with a merge commit too. Its base is `claude/tauri-2-shell`; GitHub
   retargets it to `main` when that branch is deleted on merge, otherwise change the base by hand first. After both: soak unstable, then one canary, then stable (`plan.md`, "After merge").
6. Then the optional PR 3 (end-to-end tests, rename `src/bun` to `src/core`) and the Android phase.

**Decided by the project owner**
- **2026-10-15, one instance, and servers.** "We should not allow to run multiple instances of main window." Multiple servers at once is optional
  and out of scope for now. Remember me is checked by default at the initial server login, the choice is per server, and only the user token is stored.
- **2026-10-15, Linux: Wayland first, no X11 expected** ("For linux we need support wayland first, no x11 support expected").
  `AppRun` does not force X11; X11 is neither tested nor supported; the window layer must not need screen positions.
- **2026-10-15, shipping between PR 2 and PR 2b: allowed for every channel** ("It does not matter to ship in mid pr or not").
- **2026-10-14, the window layer: split.** "I allow a regression, the goal is to migrate." PR 2 swaps the shell with one
  window and turns dragging tabs into windows off on Tauri; PR 2b ports it. Unstable users lose the feature between the two.

**Open questions for the project owner**
- Should a view window's other tabs survive when its own tab is dragged back into the main window? Task and log entry tabs can be dragged
  into windows of their own now (issue #25), but a window that shows a task opened inside it loses those tabs when its first tab goes back
  to the main window. Their data is not lost, only the open tabs. Keeping them means moving one tab instead of closing the window.
- Should Redmine's markup (Textile, Markdown) be rendered in descriptions and comments? They are shown as typed now. Rendering needs a parser and a
  sanitiser; it is the one place where the app would put server text into HTML.
- Where Linux has no Secret Service, "Remember me" cannot work. Should the app offer an encrypted file protected by a password instead, or leave it?
- What will the history of the language model conversations be keyed by (server, user, project)? It decides the first tables, and whether view
  windows need the `storage` permission.
- Who runs gates G4 to G6, and when? They block taking pull request #21 out of draft. G4 and G5 now also cover the window layer
  (on Wayland, and on Windows 11).
- Keep the title-bar drop on Windows? It needs the pointer command and the polling code. The tab drop (new) works on every
  platform without them; deleting the geometry path would remove the one piece of Rust that is more than wiring. Windows
  users would lose dropping a window by its title bar, and keep dragging its tab.
- How long should the unstable and canary soak last before stable? The plan says five or more unstable builds or one week.

## Android (started 2026-10-21)

Plan steps from `plan.md` "Next phase", and where each stands:

- **1, `tauri android init`: not done.** It needs `ANDROID_HOME` and `NDK_HOME`. The sandbox cannot reach `dl.google.com`, so the
  SDK and NDK cannot be installed here. `gen/android` has to be generated where they exist (a GitHub runner, or a machine with Android Studio).
- **Rust for `aarch64-linux-android`: not verified.** `cargo check --target aarch64-linux-android` gets as far as the `ring` build
  script, which needs the NDK's C compiler. `lib.rs` already gates the single-instance plugin behind `#[cfg(desktop)]`.
- **2, identity: open.** Still `com.gemiredmine.app` in the Capacitor config; no decision yet.
- **3, done:** `android` is in `PLATFORMS` (`scripts/release/channels.mjs`) and in `BuildInfo.platform`; `AboutView` says the app does not
  update itself on Android. `androidVersionCode()` and the overlay are not written.
- **4, network: TLS roots fixed, cleartext open.** On Android the native-roots loader reads Linux certificate paths (`/etc/ssl/certs`), which do
  not exist there, so every HTTPS request failed with "error sending request for url (...)" (seen on the owner's APK, golems.team). Android
  now uses the bundled Mozilla roots (`rustls-tls-webpki-roots`, `src-tauri/Cargo.toml`), and desktop keeps the OS roots. Verified by
  `cargo tree` (the resolved features per target) and `scripts/release/__tests__/tauri-setup.test.ts`, not on a device. A private CA
  does not work on Android yet. `network_security_config.xml` (cleartext) still needs `gen/android`.
- **5, partly:** `toEnvironment` already names "Android System WebView". Icons and the Rust targets are not done.
- **6, CI: not written.** The workflow needs the SDK on the runner, and keystore secrets as for the Windows PFX.
- **7, done:** `hasWindowLayer()` is false on Android (`isAndroidWebview()` reads the WebView's user agent, so it can be read
  synchronously). The backend still runs there, because `hasDesktopBackend()` is unchanged. Tests in `api.test.ts` and
  `AboutView.android.test.ts`.
- **8, done (2026-12-22):** `android/`, `capacitor.config.ts` and the three `@capacitor/*` packages are deleted. Nothing built from them:
  the APK's Gradle project is generated by `tauri android init` in `docker/android/Dockerfile`. The notes on steps 1, 2 and 6 above are from
  before the Docker build of 2026-10-22, below, which did them.

**Built and released (2026-10-22).** The Docker build (`docker/android/Dockerfile`) produces the release APK for each
channel, signed by `build-android.yml` with the release keystore from the `ANDROID_KEYSTORE_*` secrets. Stable is
`com.gemiredmine.app`; canary, unstable and dev add `.canary`, `.unstable` and `.dev`, as Linux and Windows do. The
version code (`androidVersionCode` in `channels.mjs`) grows with every build of one channel. Each channel's APK gets
the same capabilities as its desktop build. The channel workflows build and publish the APK with the other platforms.
Not yet run in CI: the first unstable run on `main` after the merge.

**Saved sign-ins on Android (2026-10-26).** Android had no credential store, so "Remember me" could not keep the API
key: the app said "Your sign-in could not be remembered" and asked for the password at every start. Now the key is kept
in `src-tauri/plugins/credential-vault`: the Kotlin plugin encrypts each key with a data key, which an Android Keystore
key wraps. The Keystore key needs a fingerprint or face only when the user turns that on, in Settings > Security (shown
only where the device can offer it). With it on, the data key is unlocked once, when the app starts, so the user is
asked once per start and not once per server. A cancelled prompt leaves the sign-in to the password form, and a changed
fingerprint or face set forgets the saved keys. Settings are the place for the switch (`getCredentialOptions`,
`setBiometricUnlock`).

Not verified here: the Kotlin code, the Gradle build of the plugin and the prompt on a device. The Android SDK cannot be
installed in this sandbox. `scripts/release/__tests__/credential-vault.test.ts` checks that the Kotlin commands, the
Rust registration, the permissions and the webview calls agree by name. Not done: lock on background, a backup rule that
keeps the wrapped key out of Android backups (a restored copy cannot be opened, and is forgotten), and Windows Hello.

Verified here: `npm test` (68 files, 935 tests) and `npm run typecheck`.

**Flatpak: the software centre shows the version (2026-10-27).** The Flatpak had no AppStream file, so GNOME Software showed
the branch name (`master`) as the version, and no developer or licence. `scripts/release/flatpak-metainfo.mjs` writes
`com.github.iVegas.<Channel>.metainfo.xml` with the build's version and date, the developer, the app licence (from
`package.json`) and the description. The manifest installs it under `/app/share/metainfo`. The branch name is unchanged, so
installs keep updating. A remote shows the new file once its AppStream index is regenerated (`flatpak build-update-repo`);
an installed app shows it after a reinstall. Not checked on a host yet.

**Packaging facts in one place (2026-10-27).** `scripts/release/packaging.mjs` holds the developer's name and id, the one-line
and long descriptions, the category and the licence of the descriptions. Each platform reads them: the Flatpak's AppStream
file, the Windows package (`PublisherDisplayName`, which was `Gemiredmine`, is now the developer's name), the Windows
executable's properties (Tauri takes `CompanyName` and `LegalCopyright` from the bundle settings, which were missing, so the
executable said `gemiredmine` as its company), and the Tauri bundle settings of every channel. The Windows signing identity
(`CN=Gemiredmine`) is not changed: it is what upgrades are matched on. Android's package carries only its name, version and
icon; the developer and copyright have no place in an APK's install screen, so the Android overlay carries them without showing them.

**AI agents: the MCP endpoint (2026-10-26).** The desktop app runs a local endpoint that AI agents connect to, over MCP
(Streamable HTTP, bearer token). The Rust side (`src-tauri/src/mcp.rs`) listens on 127.0.0.1 only, checks the Host, the
Origin and the token before it reads a body, and passes each request to the main window as an `mcp-request` event. The
window answers with `mcp_respond`. The message handler is portable (`src/core/mcp/`): four read-only tools over the
servers the user added, and two tools that propose a change (`log_time`, `update_task`). A proposal runs only when the user
approves it under AI agents in Settings, with the user's own key (`src/core/mcp/proposals.ts`). The token can be replaced,
which restarts a running endpoint. Proposals are kept in the app's SQLite database (migration 3, the `proposals` table): a
waiting change survives a restart, and one that was running is marked failed, not run again. The user guide is
`docs/ai-agents.md`.
Not done: a run with a real agent against a running app. The Rust module also compiles for Android, which is unverified:
the settings section, and so the start, is not shown on Android.

## Recipes

### Run the mock Redmine

```sh
node scripts/dev/mock-redmine.mjs --port 8123 [--host 0.0.0.0] [--delay-ms 31000]
```

Sign in as `alice` with the password `secret`, or add the server with the API key
`0123456789abcdef0123456789abcdef01234567`. It sends no CORS headers, like a real Redmine. Base URLs select the
behaviour: `http://127.0.0.1:8123/moved` answers 301, `/sso` answers 302 to a login page, and `/slow` answers after
`--delay-ms`. It serves 130 open issues and about 60 days of time entries.

### End-to-end tests

```sh
docker build -f docker/e2e/ubuntu-22.04.Dockerfile -t gemiredmine-e2e-ubuntu-22.04 .   # or let scripts/e2e/image.sh pull it
docker build -f docker/e2e/fedora.Dockerfile -t gemiredmine-e2e-fedora .
docker build -f docker/e2e/arch.Dockerfile -t gemiredmine-e2e-arch .
scripts/e2e/run.sh build                        # the app, in the Ubuntu 22.04 image (cold about 5 minutes)
scripts/e2e/run.sh test ubuntu-22.04 weston     # or mutter; or fedora, or arch
scripts/e2e/run.sh package                      # the pacman package, in dist/arch/<channel>/
```

- Results, the app's data folder per spec, the compositor and keyring logs, and screenshots of failed tests are under
  `.e2e/out/<distro>-<compositor>/`.
- To run one spec, add `--spec ./e2e/specs/<name>.spec.ts` to the `npx wdio run` line in `in-container.sh` for that run.
- A local run as root works; the keyring is started without capabilities then (see "PR 3b").

### Smoke-test the real Tauri app on Linux (headless)

```sh
# once, on Ubuntu 24.04
sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential libxdo-dev libssl-dev libayatana-appindicator3-dev \
  librsvg2-dev xvfb xdotool scrot x11-utils zsync squashfs-tools

CHANNEL=unstable npm run build:desktop    # cold about 4.5 minutes; rustup installs the pinned Rust by itself

WORK=$(mktemp -d)
node scripts/dev/mock-redmine.mjs --port 18123 > "$WORK/mock.log" 2>&1 &
Xvfb :99 -screen 0 1280x900x24 > "$WORK/xvfb.log" 2>&1 &
export DISPLAY=:99
XDG_DATA_HOME="$WORK/xdg" src-tauri/target/release/Gemiredmine-Unstable > "$WORK/app.log" 2>&1 &

scrot "$WORK/shot.png"                                  # look at it
xdotool mousemove 512 362 click 1; xdotool type --delay 25 "text"
```

- The window is 1024x768 at the top-left of the display. Layout changes move the coordinates, so take a screenshot first.
  On the empty start screen: server name (512, 362), URL (512, 440), user name (408, 585), password (616, 585) and
  "Add Server" (657, 764). Once signed in: the user menu (916, 32), then "About" (736, 318).
- Servers are kept in `<data folder>/gemiredmine.db` (below `$XDG_DATA_HOME/gemiredmine-unstable`, or `GEMIREDMINE_DATA_DIR`); API keys are
  in the system's credential store, for the servers where the user chose to be remembered. Without a key a launch starts at a sign-in form for the
  active server, with the user name filled in. For a clean start use a new `XDG_DATA_HOME`, and remove the keyring entries (`secret-tool clear
  service <identifier> username server:<id>`).
- **A real credential store on Linux: `docs/tauri-migration/keyring-rig/rig.sh`** (a private D-Bus session with an unlocked GNOME Keyring, a virtual
  display, the mock Redmine). `rig.sh start`, `rig.sh app`, drive it with `xdotool`, look at the keys with `rig.sh keys`, try a second start with
  `rig.sh second`, a store that hangs with `rig.sh appbare` and no bus with `rig.sh app DBUS_SESSION_BUS_ADDRESS=unix:path=/nonexistent`. With
  metacity on the display (`metacity --replace --sm-disable &`) a window can be minimised with `xdotool windowminimize`.
  To look at the data: `python3 -c "import sqlite3; ..."` on a copy, or on the file with the app stopped (`mode=ro` works while it runs).
- Allow about 3 seconds after a click before taking a screenshot; software rendering repaints slowly.
- Scroll with `xdotool click 5` (down) and `4` (up). The developer preview is at the bottom of About.
- `GEMIREDMINE_DATA_DIR=<dir>` moves the preview's data; otherwise it is `$XDG_DATA_HOME/gemiredmine-unstable`. The
  webview's own storage is `$XDG_DATA_HOME/com.gemiredmine.app.unstable`.
- To see what the app asks the browser to open, put a script called `xdg-open` that appends its arguments to a file in
  front of `PATH`.
- A private CA: start an HTTPS server with a certificate from your own CA and run the app with `SSL_CERT_FILE=<ca.pem>`.
  Only the native-roots loader reads that variable, so a successful sign-in proves the system certificates are used.
- The AppImage: `CHANNEL=unstable node scripts/release/package-linux.mjs`, then run the file with
  `--appimage-extract-and-run` (the sandbox has no FUSE). `xprop -id <window> WM_CLASS` should print the app name.
- **Testing on Wayland: `docs/tauri-migration/wayland-rig/rig.sh`.** `apt install sway grim wtype libwayland-dev libwayland-bin
  gcc curl`, then `rig.sh start` (a headless sway of 1280x900 and a virtual pointer), `rig.sh app`, and drive it with
  `rig.sh click X Y`, `rig.sh type "text"`, `rig.sh ptr "move 310 109" "wait 150" down "move 900 300" up`, `rig.sh shot f.png`
  and `rig.sh windows`. Run `node scripts/dev/mock-redmine.mjs --port 18123` first. The webview starts at about (128, 91);
  sway's title bar is 25 px. Sign in (field centres 640,428 / 640,506 / 536,652 / 744,652, button 785,828), click "Open to-do
  list" (1045,267), press on the To-do tab (310,109) and move out of the window in steps of 100 ms to detach it. sway opens the
  new window exactly over the main one, so drag it aside by sway's title bar first (press at the title, move, release) to see
  the main window's tab strip; then press on the view window's tab, move to the strip (300,110) in steps of 200 ms, and release.
  Paint is slow without a GPU: wait a second before a screenshot. The virtual keyboard loses its first key, which `rig.sh type` works around.
- To test the title-bar drop on X11 (not a target any more): Xvfb, `dbus-run-session -- metacity --replace --sm-disable &`, and
  `GDK_BACKEND=x11`. openbox and xfwm4 do not work for this (see "PR 2b").
- Stop everything by process ID (`kill $!` when you start each one). `pkill -f` matches its own shell, and so does a command line that contains the pattern. When you restart
  the app between scenarios, check with `pgrep -a Gemiredmine` that the old one is gone.
- A background command that ends in `&` inside `run_in_background` returns at once; wait for a file instead.

### Environment

- **Network from the sandbox.** Reachable: `raw.githubusercontent.com` (also the way to check that an action's tag exists),
  `registry.npmjs.org`, `index.crates.io`, `static.crates.io`, `static.rust-lang.org`, apt, and GitHub release downloads
  (the pinned `appimagetool`). Blocked: `github.com`
  pages, `api.github.com`, `codeload.github.com`, and documentation sites (`tauri.app`, `docs.rs`, `electrobun.dev`,
  `blackboard.sh`). There is no `gh` CLI; use the GitHub MCP tools (`mcp__github__*`) for pull requests.
- **`main` moves while a PR is open.** Run `git fetch origin main` and `git log HEAD..origin/main` before starting a
  step, and again before opening a pull request. The file lists in `plan.md` were checked on 2026-10-14 and can be out of date.
- **Commits.** Conventional Commits are enforced by commitlint. The sandbox installs without husky
  (`HUSKY=0 npm ci`), so the hooks do not run: run `npm test` yourself and lint the message with
  `npx --no -- commitlint < message.txt`. Commit bodies are limited to 100 characters per line.
- **Generated files.** `npm test` first runs `scripts/release/write-build-info.mjs`, which writes
  `src/shared/build-info.generated.ts` and the two `dev-preview.generated.ts` files for `$CHANNEL` (default `dev`).
  After `CHANNEL=stable npm test` those files are the stable stubs, and a plain `npx tsc` or `npx vitest` sees them.
  Run `node scripts/release/write-build-info.mjs` to reset them.
- **Test environments.** Tests run in jsdom. Tests that need real HTTP, real files, or Node's `URL` start with
  `// @vitest-environment node`.
- **Snapshots.** Do not run vitest with `-u` unless a snapshot change is intended. With `CI=true`, vitest refuses to
  write new snapshots, which is what CI does.
- **Shell traps.** `A=x && command &` puts the assignment in the background too, so `$A` is empty afterwards; set the
  variable on its own line. A removal under `/` is stopped by a safety check, and it must not be worked around.
