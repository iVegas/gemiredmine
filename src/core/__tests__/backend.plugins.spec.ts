// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { API_KEY, createMockRedmine } from '../../../scripts/dev/mock-redmine.mjs';
import { createBackend } from '../backend';
import { createMemoryDataFs } from '../diagnostics/__tests__/support/memory-data-fs';
import { openNodeSqlDatabase } from '../storage/__tests__/support/node-sql-database';

// The backend's part in the plugins, against a Redmine with the companion plugin and one without it.

const db = openNodeSqlDatabase();
const backend = createBackend(
  {
    fetch: (url, init) => fetch(url, init),
    fs: createMemoryDataFs(),
    dataDir: async () => '/data',
    database: async () => db,
    openUrl: async () => {},
    environment: async () => ({ platform: 'linux', arch: 'x64', runtime: 'test' }),
  },
  { devPreviewAvailable: false }
);

const running: Server[] = [];
async function serve(options: Parameters<typeof createMockRedmine>[0]) {
  const server = createMockRedmine(options);
  running.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, apiKey: API_KEY };
}

let access: { baseUrl: string; apiKey: string };
let without: { baseUrl: string; apiKey: string };
beforeAll(async () => {
  access = await serve({});
  without = await serve({ companion: false });
});
afterAll(() => {
  running.forEach((server) => server.close());
  db.close();
});

const segment = { id: 's:1', session_id: 's', issue_id: 12, started_at: '2026-12-30T10:00:00.000Z', tracked_seconds: 600, active_seconds: 300, idle_seconds: 0 };

describe('the features of a server', () => {
  it('are none on a Redmine without the companion plugin', async () => {
    expect(await backend.getServerFeatures(without)).toEqual({});
  });

  it('are what the companion plugin says', async () => {
    expect(await backend.getServerFeatures(access)).toEqual({ activity_tracking: { version: 1, available: true, reason: null } });
  });

  it('are not known when the server refuses the key', async () => {
    await expect(backend.getServerFeatures({ ...access, apiKey: 'wrong' })).rejects.toThrow('401');
  });

  it('take activity, once for each id', async () => {
    const send = (segments: unknown[]) => backend.postToServerFeature(access, 'activity_tracking', 'segments', { segments });

    expect(await send([segment, { ...segment, id: 's:2', issue_id: 9999 }])).toEqual({
      accepted: ['s:1'],
      rejected: [{ id: 's:2', error: 'Issue is invalid' }],
    });
    await send([{ ...segment, idle_seconds: 300 }]);

    const kept = await fetch(`${access.baseUrl}/gemiredmine/activity_tracking/segments.json`, { headers: { 'X-Redmine-API-Key': API_KEY } });
    expect(await kept.json()).toMatchObject({ total_count: 1, segments: [{ id: 's:1', idle_seconds: 300 }] });
  });

  it('are not available when they are switched off, which is a 403 for what is sent', async () => {
    const switchedOff = await serve({ featuresOn: false });
    expect((await backend.getServerFeatures(switchedOff)).activity_tracking).toMatchObject({ available: false, reason: expect.stringContaining('switched off') });
    await expect(backend.postToServerFeature(switchedOff, 'activity_tracking', 'segments', { segments: [segment] })).rejects.toMatchObject({ status: 403 });
  });

  it('are the only thing that can be reached', async () => {
    await expect(backend.postToServerFeature(access, '../issues', 'segments', {})).rejects.toThrow('not a feature');
    await expect(backend.postToServerFeature(access, 'activity_tracking', '../../users', {})).rejects.toThrow('not a feature');
  });
});

describe('what plugins keep', () => {
  it('is off and empty to begin with, and kept by plugin and server', async () => {
    expect(await backend.getPluginChoices()).toEqual({});
    expect(await backend.loadPluginData('p', 'a')).toBeNull();

    const choices = { p: { a: { enabled: true, settings: { x: 1 } } } };
    await backend.savePluginChoices(choices);
    await backend.savePluginData('p', 'a', { some: ['data'] });
    await backend.savePluginData('p', 'b', 1);

    expect(await backend.getPluginChoices()).toEqual(choices);
    expect(await backend.loadPluginData('p', 'a')).toEqual({ some: ['data'] });

    await backend.deletePluginData('p', 'a');
    expect(await backend.loadPluginData('p', 'a')).toBeNull();
    expect(await backend.loadPluginData('p', 'b')).toBe(1);
  });
});
