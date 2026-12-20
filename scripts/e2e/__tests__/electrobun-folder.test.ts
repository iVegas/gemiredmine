// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHANNELS } from '../../release/channels.mjs';
import { DEFAULT_ROTATION, DiagnosticsStore } from '../../../src/core/diagnostics/store';
import { nodeDataFs } from '../../../src/core/diagnostics/__tests__/support/node-data-fs';
import { electrobunFolder, REPORT_COUNT, ROTATION_BYTES, writeElectrobunFolder } from '../../../e2e/support/electrobun-folder';
import { DATA_DIR_NAME } from '../../../e2e/support/env';

// Gate G6's folder (e2e/specs/data-continuity.spec.ts) only proves something if it is what the app would have left.
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..');

describe("the Electrobun-era folder of the end-to-end tests", () => {
  let parent: string | undefined;
  afterEach(() => {
    if (parent) rmSync(parent, { recursive: true, force: true });
    parent = undefined;
  });

  it('is the folder of the channel that the suite builds', () => {
    expect(readFileSync(join(ROOT, 'scripts', 'e2e', 'in-container.sh'), 'utf8')).toContain('CHANNEL=unstable');
    expect(readFileSync(join(ROOT, '.github', 'workflows', 'e2e.yml'), 'utf8')).toContain('CHANNEL: unstable');
    expect(DATA_DIR_NAME).toBe(CHANNELS.unstable.dataDirName);
  });

  it('rotates at the size the app rotates at', () => {
    expect(ROTATION_BYTES).toBe(DEFAULT_ROTATION.maxBytesPerFile);
  });

  it('holds three logs of whole JSON lines under that size, and the reports', () => {
    const { logs, reports } = electrobunFolder();
    for (const text of Object.values(logs)) {
      expect(text.length).toBeLessThanOrEqual(ROTATION_BYTES);
      expect(text.length).toBeGreaterThan(ROTATION_BYTES - 200);
      for (const line of text.slice(0, -1).split('\n')) expect(() => JSON.parse(line)).not.toThrow();
    }
    expect(Object.keys(reports)).toHaveLength(REPORT_COUNT);
    expect(electrobunFolder()).toEqual(electrobunFolder());
  });

  it("makes the app's store rotate on its next write", async () => {
    parent = mkdtempSync(join(tmpdir(), 'gemi-g6-'));
    const folder = join(parent, DATA_DIR_NAME);
    const { logs } = writeElectrobunFolder(folder);
    const store = new DiagnosticsStore(nodeDataFs, join(folder, 'logs'));
    const total = Object.values(logs).reduce((sum, text) => sum + text.length, 0);
    expect(await store.totalBytes()).toBe(total);

    await store.append(['{"level":"error","scope":"webview.error","message":"next"}']);
    const read = (name: string) => readFileSync(join(folder, 'logs', name), 'utf8');
    expect(read('diagnostics.1.jsonl')).toBe(logs['diagnostics.jsonl']);
    expect(read('diagnostics.2.jsonl')).toBe(logs['diagnostics.1.jsonl']);
    expect(read('diagnostics.jsonl')).toContain('"message":"next"');
  });
});
