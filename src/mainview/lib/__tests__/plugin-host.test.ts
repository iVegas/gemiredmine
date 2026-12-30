import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import type { Plugin, PluginChoices, PluginContext, PluginManifest, PluginTimer } from '../../../shared/plugins';
import { redmineApi } from '../api';
import { hasDesktopBackend } from '../bridge';
import { inputActivityProblem, startInputActivity, stopInputActivity } from '../input-activity';
import { changePluginSetting, pluginChoices, pluginNotices, pluginStatuses, startPluginHost, turnOffPlugin, turnOnPlugin } from '../plugin-host';
import { servers, type ServerConnection } from '../store';
import { discardTimer, startTimer, timers } from '../timers';
import { currentLabel } from '../window-transport';

vi.mock('../api', () => ({
  redmineApi: {
    getServerFeatures: vi.fn(),
    postToServerFeature: vi.fn(async () => ({ ok: true })),
    getPluginChoices: vi.fn(),
    savePluginChoices: vi.fn(),
    loadPluginData: vi.fn(async () => null),
    savePluginData: vi.fn(async () => {}),
    deletePluginData: vi.fn(async () => {}),
    recordDiagnostic: vi.fn(async () => {}),
  },
}));
vi.mock('../bridge', () => ({ hasDesktopBackend: vi.fn(() => true) }));
vi.mock('../window-transport', () => ({ MAIN_LABEL: 'main', currentLabel: vi.fn(() => 'main') }));
vi.mock('../input-activity', () => ({
  inputActivityProblem: vi.fn(async () => null),
  startInputActivity: vi.fn(async () => {}),
  stopInputActivity: vi.fn(async () => null),
}));

const api = vi.mocked(redmineApi);
const KEY = 'secret-api-key';
const work: ServerConnection = { id: 'work', name: 'Work', url: 'https://work.example', apiToken: KEY };
const home: ServerConnection = { id: 'home', name: 'Home', url: 'https://home.example', apiToken: 'other-key' };

const available = { recorder: { version: 1, available: true, reason: null } };

function recorder(manifest: Partial<PluginManifest> = {}) {
  const contexts: PluginContext[] = [];
  const stop = vi.fn(async () => {});
  const plugin: Plugin = {
    manifest: {
      id: 'recorder',
      name: 'Recorder',
      version: '1.0.0',
      apiVersion: 1,
      description: '',
      records: [],
      permissions: ['timer', 'input-activity'],
      serverFeature: { name: 'recorder', minVersion: 1 },
      settings: [{ key: 'pace', label: 'Pace', options: [{ value: 1, label: 'Slow' }, { value: 2, label: 'Fast' }], default: 1 }],
      ...manifest,
    },
    start: vi.fn(async (context: PluginContext) => {
      contexts.push(context);
      return { stop };
    }),
  };
  return { plugin, contexts, stop };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

let stopHost = () => {};
async function host(plugin: Plugin, choices: PluginChoices = {}) {
  api.getPluginChoices.mockResolvedValue(choices);
  stopHost = startPluginHost([plugin]);
  await settled();
}

const on: PluginChoices = { recorder: { work: { enabled: true, settings: {} } } };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(hasDesktopBackend).mockReturnValue(true);
  vi.mocked(currentLabel).mockReturnValue('main');
  vi.mocked(inputActivityProblem).mockResolvedValue(null);
  api.getServerFeatures.mockResolvedValue(available);
  api.savePluginChoices.mockResolvedValue(undefined);
  servers.set([work, home]);
  timers.set([]);
});
afterEach(async () => {
  stopHost();
  await settled();
});

describe('the plugin host', () => {
  it('starts nothing, and asks no server anything, until the user turns a plugin on', async () => {
    const { plugin } = recorder();
    await host(plugin);

    expect(plugin.start).not.toHaveBeenCalled();
    expect(api.getServerFeatures).not.toHaveBeenCalled();
  });

  it('runs plugins in the main window of the desktop app only', async () => {
    const { plugin } = recorder();
    vi.mocked(currentLabel).mockReturnValue('view-1');
    await host(plugin, on);

    expect(api.getPluginChoices).not.toHaveBeenCalled();
    expect(plugin.start).not.toHaveBeenCalled();
  });

  it('turns a plugin on for one server, and keeps the choice', async () => {
    const { plugin, contexts } = recorder();
    await host(plugin);

    await turnOnPlugin(plugin, work);

    expect(contexts).toHaveLength(1);
    expect(api.savePluginChoices).toHaveBeenCalledWith(on);
    expect(api.getServerFeatures).not.toHaveBeenCalledWith(expect.objectContaining({ baseUrl: home.url }));
  });

  it.each([
    ['does not have the feature', {}, 'Work does not support this.'],
    ['has it, but not for this user', { recorder: { version: 1, available: false, reason: 'You need a permission for this.' } }, 'You need a permission for this.'],
    ['has an older version of it', { recorder: { version: 0, available: true, reason: null } }, 'older version'],
  ])('refuses to turn one on when the server %s', async (_case, features, reason) => {
    const { plugin } = recorder();
    await host(plugin);
    api.getServerFeatures.mockResolvedValue(features);

    await expect(turnOnPlugin(plugin, work)).rejects.toThrow(reason);

    expect(plugin.start).not.toHaveBeenCalled();
    expect(api.savePluginChoices).not.toHaveBeenCalled();
  });

  it('refuses to turn one on where the device cannot measure input', async () => {
    const { plugin } = recorder();
    await host(plugin);
    vi.mocked(inputActivityProblem).mockResolvedValue('Not on this device.');

    await expect(turnOnPlugin(plugin, work)).rejects.toThrow('Not on this device.');
    expect(plugin.start).not.toHaveBeenCalled();
  });

  it('does not run one whose choice could not be saved', async () => {
    const { plugin } = recorder();
    await host(plugin);
    api.savePluginChoices.mockRejectedValue(new Error('disk full'));

    await expect(turnOnPlugin(plugin, work)).rejects.toThrow('disk full');
    expect(plugin.start).not.toHaveBeenCalled();
    expect(get(pluginChoices)).toEqual({});
  });

  it('starts what was on at the last run, and stops it with the sign-in', async () => {
    const { plugin, contexts, stop } = recorder();
    await host(plugin, on);
    expect(contexts).toHaveLength(1);

    servers.set([{ ...work, apiToken: undefined }, home]);
    await settled();
    expect(stop).toHaveBeenCalledTimes(1);

    servers.set([work, home]);
    await settled();
    expect(contexts).toHaveLength(2);
  });

  it('says so when one that is on cannot start, above the user\'s work', async () => {
    const { plugin } = recorder({ id: 'activity-tracking' });
    api.getServerFeatures.mockRejectedValue(new Error('no connection'));
    await host(plugin, { 'activity-tracking': on.recorder });

    expect(get(pluginNotices)).toMatchObject([{ server: { id: 'work' }, status: { state: 'problem', message: expect.stringContaining('no connection') } }]);
  });

  it('turns one off at once, and deletes what it kept', async () => {
    const { plugin, contexts, stop } = recorder();
    await host(plugin, on);
    contexts[0].show({ state: 'recording', message: 'On.' });

    await turnOffPlugin('recorder', 'work');

    expect(stop).toHaveBeenCalled();
    expect(api.deletePluginData).toHaveBeenCalledWith('recorder', 'work');
    expect(get(pluginChoices).recorder.work.enabled).toBe(false);
    expect(get(pluginStatuses)).toEqual({});
  });

  it('starts one again when its setting changes, with the new value', async () => {
    const { plugin, contexts, stop } = recorder();
    await host(plugin, on);
    expect(contexts[0].settings).toEqual({ pace: 1 });

    await changePluginSetting('recorder', 'work', 'pace', 2);

    expect(stop).toHaveBeenCalledTimes(1);
    expect(contexts[1].settings).toEqual({ pace: 2 });
  });

  it('forgets the choice and the data of a server that was removed', async () => {
    const { plugin, stop } = recorder();
    await host(plugin, on);

    servers.set([home]);
    await settled();

    expect(stop).toHaveBeenCalled();
    expect(get(pluginChoices)).toEqual({ recorder: {} });
    expect(api.deletePluginData).toHaveBeenCalledWith('recorder', 'work');
  });
});

describe('what a plugin gets', () => {
  it('is only what its manifest names', async () => {
    const { plugin, contexts } = recorder({ permissions: [], serverFeature: undefined });
    await host(plugin, on);

    expect(Object.keys(contexts[0]).sort()).toEqual(['settings', 'show', 'storage']);
  });

  it('holds no API key', async () => {
    const { plugin, contexts } = recorder();
    await host(plugin, on);

    expect(JSON.stringify(contexts[0])).not.toContain(KEY);
    await contexts[0].server?.post('things', { a: 1 });
    expect(api.postToServerFeature).toHaveBeenCalledWith({ baseUrl: work.url, apiKey: KEY }, 'recorder', 'things', { a: 1 });
  });

  it('says why the server refuses, when it took the feature away meanwhile', async () => {
    const { plugin, contexts } = recorder();
    await host(plugin, on);
    const refused = Object.assign(new Error('403 Forbidden'), { status: 403 });
    api.postToServerFeature.mockRejectedValueOnce(refused).mockRejectedValueOnce(refused);

    // Still offered: the refusal is about something else.
    await expect(contexts[0].server?.post('things', {})).rejects.toThrow('403 Forbidden');
    api.getServerFeatures.mockResolvedValue({ recorder: { version: 1, available: false, reason: 'Recording is switched off.' } });
    await expect(contexts[0].server?.post('things', {})).rejects.toThrow('Recording is switched off.');
  });

  it('is the timer of its own server, told once for each change', async () => {
    const { plugin, contexts } = recorder();
    await host(plugin, on);
    const seen: (PluginTimer | null)[] = [];
    contexts[0].timer?.subscribe((timer) => seen.push(timer));

    startTimer({ serverId: 'work', taskId: 12, subject: 'Fix' });
    startTimer({ serverId: 'work', taskId: 12, subject: 'Fix' });
    startTimer({ serverId: 'home', taskId: 7, subject: 'Garden' });
    discardTimer({ serverId: 'home', taskId: 7 });

    expect(seen.map((timer) => timer?.taskId ?? null)).toEqual([null, 12, null]);
  });

  it('measures input for the plugin that asked, until it stops', async () => {
    const { plugin, contexts } = recorder();
    await host(plugin, on);
    const listener = vi.fn();

    await contexts[0].inputActivity?.start(listener);
    const receive = vi.mocked(startInputActivity).mock.calls[0][0];
    receive({ startedAt: 'now', trackedSeconds: 60, activeSeconds: 3 });
    await contexts[0].inputActivity?.stop();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(stopInputActivity).toHaveBeenCalledWith(receive);
  });
});
