import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A developer preview folder as an Electrobun build of the unstable channel left it (gate G6): the preview on, three
 * log files that have rotated, and twelve feedback reports. The layout and the formats are those that
 * src/core/diagnostics/__tests__/data-dir.golden.spec.ts pins; the Runtime line names Bun, as Electrobun's did.
 *
 * The current log is a few bytes short of the 512 KiB at which the store rotates, so the next write moves every file
 * along by one.
 */

/** The size at which `DiagnosticsStore` rotates (`DEFAULT_ROTATION.maxBytesPerFile`). */
export const ROTATION_BYTES = 512 * 1024;
export const REPORT_COUNT = 12;

const LOG_NAMES = ['diagnostics.jsonl', 'diagnostics.1.jsonl', 'diagnostics.2.jsonl'] as const;

/** The text of each log file, by name, newest first. */
export type ElectrobunLogs = Record<(typeof LOG_NAMES)[number], string>;

export interface ElectrobunFolder {
  logs: ElectrobunLogs;
  /** Report file names, with their text. */
  reports: Record<string, string>;
}

/** One aggregated entry, written as `DevPreview.flush` writes it. */
function entry(file: number, index: number): string {
  const minute = String(index % 60).padStart(2, '0');
  const at = `2026-0${7 + file}-14T09:${minute}:00.000Z`;
  return JSON.stringify({
    level: index % 5 === 0 ? 'warn' : 'error',
    scope: index % 3 === 0 ? 'rpc.listTimeEntries' : 'rpc.listIssues',
    message: `Redmine API request failed: 503 Service Unavailable (electrobun log ${file}, entry ${index})`,
    count: 1 + (index % 4),
    first: at,
    last: at,
  });
}

/** Whole lines that add up to exactly `bytes`: the last one ends in spaces, which JSON allows. All text is ASCII. */
function logOfSize(file: number, bytes: number): string {
  let text = '';
  for (let index = 0; ; index++) {
    const line = `${entry(file, index)}\n`;
    if (text.length + line.length > bytes) break;
    text += line;
  }
  return `${text.slice(0, -1)}${' '.repeat(bytes - text.length)}\n`;
}

function report(index: number): [string, string] {
  const stamp = `2026-${String(7 + (index % 3)).padStart(2, '0')}-${String(10 + index).padStart(2, '0')}T08-30-00-000Z`;
  const text = [
    '## Description',
    '',
    `Electrobun-era report ${index + 1}`,
    '',
    '## Environment',
    '',
    '- Product: Gemiredmine Unstable',
    `- Version: 1.0.0-unstable.${index + 1} (unstable channel)`,
    '- Build: commit e1ec7b0, built 2026-07-01T00:00:00.000Z',
    '- Platform: linux x64',
    '- Runtime: bun 1.2.19',
    '',
  ].join('\n');
  return [`feedback-${stamp}.md`, text];
}

/** The folder's contents, the same on every call. */
export function electrobunFolder(): ElectrobunFolder {
  return {
    logs: {
      'diagnostics.jsonl': logOfSize(0, ROTATION_BYTES - 40),
      'diagnostics.1.jsonl': logOfSize(1, ROTATION_BYTES - 113),
      'diagnostics.2.jsonl': logOfSize(2, ROTATION_BYTES - 7),
    },
    reports: Object.fromEntries(Array.from({ length: REPORT_COUNT }, (_, index) => report(index))),
  };
}

/** Replaces `folder` with the Electrobun-era folder: folders 0700, files 0600, as the app makes them. */
export function writeElectrobunFolder(folder: string): ElectrobunFolder {
  const contents = electrobunFolder();
  rmSync(folder, { recursive: true, force: true });
  const write = (path: string, text: string) => {
    writeFileSync(path, text);
    chmodSync(path, 0o600);
  };
  const dir = (path: string) => {
    mkdirSync(path, { recursive: true });
    chmodSync(path, 0o700);
  };
  dir(folder);
  write(join(folder, 'settings.json'), '{\n  "devPreviewEnabled": true\n}');
  dir(join(folder, 'logs'));
  for (const name of LOG_NAMES) write(join(folder, 'logs', name), contents.logs[name]);
  dir(join(folder, 'feedback'));
  for (const [name, text] of Object.entries(contents.reports)) write(join(folder, 'feedback', name), text);
  return contents;
}
