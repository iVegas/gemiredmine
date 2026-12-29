# Gemiredmine in Blood

An experimental version of the app written in [Blood](https://github.com/anomalyco/blood). It exists to compare the two
versions, lives on a branch of its own, and is not part of any release.

> **Use it with a test server only.** Blood is pre-alpha, and its TLS has had no security audit. The API key goes over it.

It is one native window drawn by Blood's `ui` package: no webview, no TypeScript, no Rust shell.

## What it does

The core Redmine workflow, in the Plain layout: add and switch servers, sign in with a password or an API key, dashboard,
project filter, calendar (logged time and due tasks), to-do list, a task with its description, files, relations, history and
logged time, changing its status and priority, and logging, changing and deleting time.

## What it does not do

- **Stay signed in.** Blood has no access to the system's keyring on Linux, so the API key is kept in memory only and you
  sign in at every start. Servers and the username are saved in `$XDG_DATA_HOME/gemiredmine-blood/gemiredmine.db`.
- Tabs and separate windows, the Workbench and Board layouts, the assistant, MCP, the developer preview and feedback, and
  editing a task beyond its status and priority.
- Packages and updates. It has been run on Linux (X11) only.
- Screen readers and Wayland input methods, which Blood's `ui` does not support on Linux yet.

## Set up (Linux)

1. Blood 0.0.26, clang 19 or newer, and the development files of fontconfig, FreeType, HarfBuzz, xcb, xkbcommon and Wayland.
2. [wgpu-native](https://github.com/gfx-rs/wgpu-native/releases) v29.0.1.1: its headers in `/usr/local/include/webgpu` and
   `libwgpu_native.so` in `/usr/local/lib`.
3. A Vulkan driver. Mesa's llvmpipe is enough on a machine without a GPU.

## Commands

Run these in `blood/`. If clang has a version in its name, set `BLOOD_CC`, for example `BLOOD_CC=clang-19`.

```sh
blood check && blood lint && blood test
blood build --dev -o /tmp/gemiredmine-blood       # quick, not optimised
blood build --release -o /tmp/gemiredmine-blood
```

`node scripts/dev/mock-redmine.mjs` starts a fake Redmine to try it with (`alice` / `secret`).

## Compare it with the app

`measure.mjs` starts both versions in turn on a virtual display and measures them from the outside, so neither contains code
for it. It needs Xvfb and xdotool, and takes about 25 seconds a round.

```sh
CHANNEL=unstable npm run build:desktop
node blood/measure.mjs --blood /tmp/gemiredmine-blood --tauri src-tauri/target/release/Gemiredmine-Unstable
```

### Results of 29 December 2026

One Linux machine with 4 cores and no GPU, so both versions drew in software. The app is an unstable build of `c9ab411`.
The first six rows are medians of 4 rounds of `measure.mjs`; the build and test times are single runs.

| | Blood | The app (Tauri) |
| --- | --- | --- |
| Start until the window is drawn | 192 ms | 665 ms |
| Start until the first screen is complete | 192 ms | 1,013 ms |
| Sending the sign-in form until the dashboard is complete | 48 ms | 475 ms |
| Memory (PSS), first screen / dashboard with data | 140 / 145 MB | 350 / 411 MB |
| CPU while nobody touches it | 0% | 0.2% |
| Processes | 1 | 3 |
| Executable | 8.6 MB | 17.0 MB |
| Libraries it needs besides | 9.3 MB of wgpu-native, which the app must bring | WebKitGTK (127 MB), from the system |
| Clean release build | 70 s | 291 s |
| Release build after a change of one line | 6 s | 118 s |
| Lines of code without tests and blank lines | 1,897 | 15,291 |
| Tests | 21 in 11 s | 1,438 in 40 s |

The versions do not do the same amount of work: the app has far more features, which explains much of the difference in code,
build time and tests, and part of the rest. Not measured: a real GPU, Windows, macOS, Wayland, a large or slow Redmine
server, and battery use.

## Where things are

| Folder | What it holds |
| --- | --- |
| `main.blood` | The window, the database file, and the three workers that talk to Redmine |
| `app/` | State and what changes it, the screens, their look, and the saved servers |
| `redmine/` | The REST client and its types |
| `work/` | Dates, hours, and the texts of history and relations |
