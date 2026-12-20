// End-to-end tests of the built desktop app, through tauri-driver (docs/tauri-migration/progress.md, "PR 3b").
// scripts/e2e/run.sh runs them in a container; the environment comes from scripts/e2e/in-container.sh:
//   E2E_APP            the executable to test (required)
//   E2E_OUT            where the logs and each spec's data folder go (default .e2e/out/local)
//   E2E_NATIVE_DRIVER  the WebDriver server tauri-driver talks to: WebKitWebDriver on Linux (found on the PATH), the
//                      path of msedgedriver on Windows
//   TAURI_DRIVER       the tauri-driver executable (default: on the PATH)
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { connect } from 'node:net';
import { basename, join, resolve } from 'node:path';
import { browser } from '@wdio/globals';
import { writeElectrobunFolder } from './support/electrobun-folder.ts';
import { MOCK_PORT, appDataDirFor, appEnvironmentFor, dataHomeFor } from './support/env.ts';

const app = process.env.E2E_APP;
if (!app) throw new Error('Set E2E_APP to the executable to test.');
const out = resolve(process.env.E2E_OUT ?? '.e2e/out/local');
const DRIVER_PORT = 4444;

let mock: ChildProcess | undefined;
let driver: ChildProcess | undefined;

function waitForPort(port: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((done, fail) => {
    const attempt = () => {
      const socket = connect(port, '127.0.0.1');
      socket.once('connect', () => {
        socket.end();
        done();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() > deadline) fail(new Error(`Nothing listens on port ${port} after ${timeoutMs} ms.`));
        else setTimeout(attempt, 200);
      });
    };
    attempt();
  });
}

function stop(child: ChildProcess | undefined) {
  if (child && child.exitCode === null) child.kill();
}

export const config: WebdriverIO.Config = {
  runner: 'local',
  tsConfigPath: './e2e/tsconfig.json',
  // In this order: each spec file starts the app with a data folder of its own, so none depends on another.
  specs: [
    './specs/sign-in.spec.ts',
    './specs/restart.spec.ts',
    './specs/single-instance.spec.ts',
    './specs/detail-tabs.spec.ts',
    './specs/view-window.spec.ts',
    './specs/data-continuity.spec.ts',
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
    mock = spawn(process.execPath, ['scripts/dev/mock-redmine.mjs', '--port', String(MOCK_PORT), '--delay-ms', '31000'], {
      stdio: 'ignore',
    });
    await waitForPort(MOCK_PORT, 10_000);
  },
  onComplete: () => stop(mock),

  // A tauri-driver per spec file, so the app it starts has that spec's data folder (support/env.ts). A restart inside a
  // spec keeps the folder.
  beforeSession: async (_config, _capabilities, specs) => {
    const spec = basename(specs[0] ?? 'spec');
    const dataHome = dataHomeFor(spec);
    rmSync(dataHome, { recursive: true, force: true });
    mkdirSync(dataHome, { recursive: true });
    // On a Windows runner a spec's app folder can be outside dataHome (support/env.ts).
    rmSync(appDataDirFor(spec), { recursive: true, force: true });
    // Gate G6: the app starts on the folder an Electrobun build left behind.
    if (spec === 'data-continuity.spec.ts') writeElectrobunFolder(appDataDirFor(spec));
    const args = process.env.E2E_NATIVE_DRIVER ? ['--native-driver', process.env.E2E_NATIVE_DRIVER] : [];
    driver = spawn(process.env.TAURI_DRIVER ?? 'tauri-driver', args, {
      env: { ...appEnvironmentFor(spec), TAURI_WEBVIEW_AUTOMATION: 'true' },
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    await waitForPort(DRIVER_PORT, 15_000);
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
