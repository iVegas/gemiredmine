import { join, resolve } from 'node:path';

/** The port of the mock Redmine that e2e/wdio.conf.ts starts. */
export const MOCK_PORT = 18123;
export const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}`;

/** The data folder (XDG_DATA_HOME) of the app that a spec file drives. */
export function dataHomeFor(spec: string): string {
  return join(resolve(process.env.E2E_OUT ?? '.e2e/out/local'), 'data', spec.replace(/\.spec\.ts$/, ''));
}

/**
 * The environment that starts the app with a spec's data folder. XDG_DATA_HOME also moves the webview's own storage on
 * Linux; GEMIREDMINE_DATA_DIR moves the app's database on every system (Windows finds %LOCALAPPDATA% without reading
 * the variable).
 */
export function appEnvironmentFor(spec: string): NodeJS.ProcessEnv {
  const dataHome = dataHomeFor(spec);
  return { ...process.env, XDG_DATA_HOME: dataHome, GEMIREDMINE_DATA_DIR: join(dataHome, 'gemiredmine') };
}
