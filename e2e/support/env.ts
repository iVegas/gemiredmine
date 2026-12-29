import { join, resolve } from 'node:path';

/** The port of the mock Redmine that e2e/wdio.conf.ts starts. */
export const MOCK_PORT = 18123;
export const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}`;

/** The app's own data folder name for the channel that the suite builds (`CHANNEL=unstable`; channels.mjs). */
export const DATA_DIR_NAME = 'gemiredmine-unstable';

/**
 * Spec files whose app finds its data folder where a user's copy would, without `GEMIREDMINE_DATA_DIR`: under
 * `XDG_DATA_HOME` on Linux, and under `%LOCALAPPDATA%` on a Windows CI runner. A Windows computer of a developer
 * keeps its own folder: there the variable stays.
 */
const DEFAULT_LOCATION_SPECS = new Set(['data-continuity.spec.ts']);

/** The data folder (XDG_DATA_HOME) of the app that a spec file drives. */
export function dataHomeFor(spec: string): string {
  return join(resolve(process.env.E2E_OUT ?? '.e2e/out/local'), 'data', spec.replace(/\.spec\.ts$/, ''));
}

function usesDefaultLocation(spec: string): boolean {
  if (!DEFAULT_LOCATION_SPECS.has(spec)) return false;
  return process.platform !== 'win32' || (process.env.CI === 'true' && Boolean(process.env.LOCALAPPDATA));
}

/** The folder that holds the app's database and developer preview, for a spec file. */
export function appDataDirFor(spec: string): string {
  if (!usesDefaultLocation(spec)) return join(dataHomeFor(spec), 'gemiredmine');
  const base = process.platform === 'win32' ? (process.env.LOCALAPPDATA as string) : dataHomeFor(spec);
  return join(base, DATA_DIR_NAME);
}

/** The folder for the webview's own storage on Windows, for a spec file. On Linux XDG_DATA_HOME decides. */
export function webviewDataDirFor(spec: string): string {
  return join(dataHomeFor(spec), 'webview');
}

/**
 * The environment that starts the app with a spec's data folder. XDG_DATA_HOME also moves the webview's own storage on
 * Linux; GEMIREDMINE_DATA_DIR moves the app's database on every system (Windows finds %LOCALAPPDATA% without reading
 * the variable).
 */
export function appEnvironmentFor(spec: string): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = { ...process.env, XDG_DATA_HOME: dataHomeFor(spec) };
  delete environment.GEMIREDMINE_DATA_DIR;
  if (!usesDefaultLocation(spec)) environment.GEMIREDMINE_DATA_DIR = appDataDirFor(spec);
  return environment;
}
