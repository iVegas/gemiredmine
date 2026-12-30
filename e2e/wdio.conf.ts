// End-to-end tests of the built desktop app, through tauri-driver (docs/tauri-migration/progress.md, "PR 3b").
// scripts/e2e/run.sh runs them in a container; the environment comes from scripts/e2e/in-container.sh:
//   E2E_APP            the executable to test (required)
//   E2E_OUT            where the logs and each spec's data folder go (default .e2e/out/local)
//   E2E_NATIVE_DRIVER  the WebDriver server tauri-driver talks to: WebKitWebDriver on Linux (found on the PATH), the
//                      path of msedgedriver on Windows
//   TAURI_DRIVER       the tauri-driver executable (default: on the PATH)
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { browser } from '@wdio/globals';
import { writeElectrobunFolder } from './support/electrobun-folder.ts';
import { startMock, stop, waitForFreePort, waitForPort } from './support/processes.ts';
import { appDataDirFor, appEnvironmentFor, dataHomeFor, webviewDataDirFor } from './support/env.ts';

const app = process.env.E2E_APP;
if (!app) throw new Error('Set E2E_APP to the executable to test.');
const out = resolve(process.env.E2E_OUT ?? '.e2e/out/local');
const DRIVER_PORT = 4444;
// Where tauri-driver starts the native driver, and forwards every request to.
const NATIVE_DRIVER_PORT = 4445;

let mock: ChildProcess | undefined;
let driver: ChildProcess | undefined;

export const config: WebdriverIO.Config = {
  runner: 'local',
  tsConfigPath: './e2e/tsconfig.json',
  // In this order: each spec file starts the app with a data folder of its own, so none depends on another.
  specs: [
    './specs/sign-in.spec.ts',
    './specs/restart.spec.ts',
    './specs/single-instance.spec.ts',
    './specs/quitting-instance.spec.ts',
    './specs/detail-tabs.spec.ts',
    './specs/timer.spec.ts',
    './specs/plugins.spec.ts',
    './specs/workbench.spec.ts',
    './specs/board.spec.ts',
    './specs/layout-choice.spec.ts',
    './specs/view-window.spec.ts',
    './specs/data-continuity.spec.ts',
    './specs/about.spec.ts',
  ],
  maxInstances: 1,
  hostname: '127.0.0.1',
  port: DRIVER_PORT,
  capabilities: [
    {
      // WebKitWebDriver speaks classic WebDriver only.
      'wdio:enforceWebDriverClassic': true,
      'tauri:options': { application: app },
    } as WebdriverIO.Capabilities,
  ],
  logLevel: 'warn',
  outputDir: join(out, 'wdio'),
  framework: 'mocha',
  mochaOpts: { ui: 'bdd', timeout: 120_000 },
  reporters: ['spec'],
  waitforTimeout: 20_000,
  connectionRetryCount: 1,

  // One mock Redmine for the whole run. /slow answers after 31 s, after the app has given up at 30 s.
  onPrepare: async () => {
    mkdirSync(out, { recursive: true });
    mock = await startMock();
  },
  onComplete: () => stop(mock),

  // A tauri-driver per spec file, so the app it starts has that spec's data folder (support/env.ts). A restart inside a
  // spec keeps the folder.
  beforeSession: async (_config, capabilities, specs) => {
    const spec = basename(specs[0] ?? 'spec');
    const dataHome = dataHomeFor(spec);
    rmSync(dataHome, { recursive: true, force: true });
    mkdirSync(dataHome, { recursive: true });
    // On a Windows runner a spec's app folder can be outside dataHome (support/env.ts).
    rmSync(appDataDirFor(spec), { recursive: true, force: true });
    // By default msedgedriver gives each session a temporary folder for WebView2, and deletes it at the end. The webview's
    // storage must outlive a restart inside a spec, as it does for a user and on Linux.
    if (process.platform === 'win32') {
      Object.assign(capabilities, {
        'tauri:options': { application: app, webviewOptions: { userDataFolder: webviewDataDirFor(spec) } },
      });
    }
    // Gate G6: the app starts on the folder an Electrobun build left behind.
    if (spec === 'data-continuity.spec.ts') writeElectrobunFolder(appDataDirFor(spec));
    // The previous spec's drivers may still be ending: tauri-driver does not wait for the native driver it stops. With a
    // port still taken, the waits below would find the old drivers.
    await Promise.all([waitForFreePort(DRIVER_PORT, 15_000), waitForFreePort(NATIVE_DRIVER_PORT, 15_000)]);
    const args = ['--port', String(DRIVER_PORT), '--native-port', String(NATIVE_DRIVER_PORT)];
    if (process.env.E2E_NATIVE_DRIVER) args.push('--native-driver', process.env.E2E_NATIVE_DRIVER);
    driver = spawn(process.env.TAURI_DRIVER ?? 'tauri-driver', args, {
      env: { ...appEnvironmentFor(spec), TAURI_WEBVIEW_AUTOMATION: 'true' },
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    // WebdriverIO skips afterSession when the session could not be created. The driver must not outlive this spec's
    // worker then either, or the next spec would find its port taken.
    process.once('exit', () => stop(driver));
    // tauri-driver listens without waiting for the native driver, which can be slower to start.
    await Promise.all([waitForPort(DRIVER_PORT, 15_000), waitForPort(NATIVE_DRIVER_PORT, 15_000)]);
  },
  afterSession: () => stop(driver),

  // A screenshot of each failed test, next to the logs.
  afterTest: async (test, _context, { passed }) => {
    if (passed) return;
    const folder = join(out, 'screenshots');
    mkdirSync(folder, { recursive: true });
    const name = `${test.parent} ${test.title}`.replace(/[^a-z0-9]+/gi, '-').slice(0, 120);
    await browser.saveScreenshot(join(folder, `${name}.png`)).catch(() => undefined);
  },
};
