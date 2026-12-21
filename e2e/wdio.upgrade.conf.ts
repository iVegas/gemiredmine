// Gate G5: the published unstable MSIX upgraded in place to this build, on a Windows CI runner
// (docs/tauri-migration/progress.md, "Gate G5"). scripts/e2e/windows-upgrade.ps1 runs first: it installs the published
// package and leaves the new one ready. The two spec files are one story: the first uses the published app, then this
// file upgrades it, and the second looks at what the new one kept.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { browser } from '@wdio/globals';
import { startMock, stop, waitForPort } from './support/processes.ts';
import {
  DEBUG_PORT,
  clearAutomationEnvironment,
  closePackagedApp,
  setAutomationEnvironment,
  startPackagedApp,
  upgradePackage,
} from './support/windows-package.ts';

if (process.env.CI !== 'true') throw new Error('The upgrade tests replace the installed app and its data: CI only.');
const nativeDriver = process.env.E2E_NATIVE_DRIVER;
if (!nativeDriver) throw new Error('Set E2E_NATIVE_DRIVER to the path of msedgedriver.');
const out = resolve(process.env.E2E_OUT ?? '.e2e/out/windows-upgrade');
const DRIVER_PORT = 4445;

let mock: ChildProcess | undefined;
let driver: ChildProcess | undefined;

export const config: WebdriverIO.Config = {
  runner: 'local',
  tsConfigPath: './e2e/tsconfig.json',
  specs: ['./upgrade/before.spec.ts', './upgrade/after.spec.ts'],
  maxInstances: 1,
  // Without the first half there is nothing for the second to find.
  bail: 1,
  hostname: '127.0.0.1',
  port: DRIVER_PORT,
  capabilities: [
    {
      browserName: 'webview2',
      'wdio:enforceWebDriverClassic': true,
      'ms:edgeOptions': { debuggerAddress: `127.0.0.1:${DEBUG_PORT}` },
    } as WebdriverIO.Capabilities,
  ],
  logLevel: 'warn',
  outputDir: join(out, 'wdio'),
  framework: 'mocha',
  mochaOpts: { ui: 'bdd', timeout: 120_000 },
  reporters: ['spec'],
  waitforTimeout: 20_000,
  connectionRetryCount: 1,

  onPrepare: async () => {
    mkdirSync(out, { recursive: true });
    mock = await startMock();
    setAutomationEnvironment();
  },
  onComplete: () => {
    clearAutomationEnvironment();
    stop(mock);
  },

  beforeSession: async (_config, _capabilities, specs) => {
    if (basename(specs[0] ?? '') === 'after.spec.ts') upgradePackage();
    startPackagedApp();
    await waitForPort(DEBUG_PORT, 60_000);
    driver = spawn(nativeDriver, [`--port=${DRIVER_PORT}`], { shell: true, stdio: ['ignore', 'inherit', 'inherit'] });
    await waitForPort(DRIVER_PORT, 15_000);
  },
  afterSession: () => {
    // taskkill /T also ends the msedgedriver that
    // the .cmd wrapper started.
    if (driver?.pid) spawnSync('taskkill', ['/PID', String(driver.pid), '/T', '/F'], { stdio: 'ignore' });
    closePackagedApp();
  },

  afterTest: async (test, _context, { passed }) => {
    if (passed) return;
    const folder = join(out, 'screenshots');
    mkdirSync(folder, { recursive: true });
    const name = `${test.parent} ${test.title}`.replace(/[^a-z0-9]+/gi, '-').slice(0, 120);
    await browser.saveScreenshot(join(folder, `${name}.png`)).catch(() => undefined);
  },
};
