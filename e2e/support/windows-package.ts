// The installed Windows package that the upgrade tests drive (e2e/wdio.upgrade.conf.ts). Windows starts a packaged app,
// not tauri-driver, so its settings go into the user's environment and msedgedriver attaches to it once it runs.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR_NAME } from './env.ts';

/** The port of the main window's WebView2, which msedgedriver attaches to. */
export const DEBUG_PORT = 9333;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}: run scripts/e2e/windows-upgrade.ps1 first.`);
  return value;
}

/** Runs Windows PowerShell, which has the Appx module, and returns what it printed. */
function powershell(script: string): string {
  const env = { ...process.env };
  // pwsh's module path hides Windows PowerShell's own modules from it.
  for (const name of Object.keys(env)) if (name.toLowerCase() === 'psmodulepath') delete env[name];
  return execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; ${script}`], {
    encoding: 'utf8',
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

/** Sets what a WebDriver session tells the app (src-tauri/src/automation.rs), for apps that Windows starts. */
export function setAutomationEnvironment() {
  powershell(
    `[Environment]::SetEnvironmentVariable('TAURI_WEBVIEW_AUTOMATION', 'true', 'User'); ` +
      `[Environment]::SetEnvironmentVariable('WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS', '--remote-debugging-port=${DEBUG_PORT}', 'User')`,
  );
}

export function clearAutomationEnvironment() {
  powershell(
    `foreach ($name in 'TAURI_WEBVIEW_AUTOMATION', 'WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS') { [Environment]::SetEnvironmentVariable($name, $null, 'User') }`,
  );
}

/** Starts the installed app as the Start menu does. */
export function startPackagedApp() {
  powershell(`Start-Process 'shell:AppsFolder\\${required('E2E_PACKAGE_FAMILY')}!App'`);
}

/** Closes the app's window and waits for its process to end, so everything it keeps is written. */
export function closePackagedApp() {
  powershell(
    `$running = @(Get-Process -Name 'Gemiredmine-Unstable' -ErrorAction SilentlyContinue); ` +
      `foreach ($process in $running) { [void]$process.CloseMainWindow() }; ` +
      `foreach ($process in $running) { if (-not $process.WaitForExit(15000)) { $process.Kill(); throw 'The app did not end within 15 s of closing its window.' } }`,
  );
}

/** Installs the new package over the published one. */
export function upgradePackage() {
  powershell(`Add-AppxPackage -Path '${required('E2E_NEW_PACKAGE')}'`);
}

export function installedVersion(): string {
  return powershell(`(Get-AppxPackage -Name '${required('E2E_PACKAGE_NAME')}').Version`);
}

/** The executables of the running app. */
export function runningExecutables(): string[] {
  return powershell(`(Get-Process -Name 'Gemiredmine-Unstable').Path`).split(/\r?\n/).filter(Boolean);
}

/** Where Windows keeps what the packaged app writes to %LOCALAPPDATA%, and the folder that the app itself names. */
export function dataFolders() {
  const local = required('LOCALAPPDATA');
  return {
    named: join(local, DATA_DIR_NAME),
    redirected: join(local, 'Packages', required('E2E_PACKAGE_FAMILY'), 'LocalCache', 'Local', DATA_DIR_NAME),
  };
}

/** The one of the two folders that exists. */
export function realDataFolder(): string {
  const { named, redirected } = dataFolders();
  const found = [redirected, named].filter(folder => existsSync(folder));
  if (found.length !== 1) throw new Error(`Expected the app's data in one of two folders, found ${found.length}: ${found.join(', ')}`);
  return found[0] as string;
}
