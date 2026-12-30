import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import App from '../App.svelte';
import { redmineApi } from '../lib/api';
import { serversRestored } from '../lib/persistence';
import { activeServerId, servers } from '../lib/store';
import { themeId } from '../lib/theme';
import { timers } from '../lib/timers';
import { openView, resetViews } from '../lib/views';

vi.mock('../lib/api', () => ({ redmineApi: new Proxy({} as Record<string, unknown>, { get: (api, name: string) => (api[name] ??= vi.fn()) }) }));
vi.mock('../lib/plugin-host', async (original) => {
  const { readable } = await import('svelte/store');
  const { activityTracking } = await import('../../plugins/activity-tracking');
  const server = { id: '1', name: 'Dev', url: 'https://dev.local', apiToken: 'key' };
  const status = { state: 'recording', message: 'Recording your activity on #12.' };
  return {
    ...(await original<object>()),
    startPluginHost: () => () => {},
    pluginNotices: readable([{ key: 'activity-tracking/1', manifest: activityTracking.manifest, server, status }]),
  };
});

const api = vi.mocked(redmineApi);

// Recording the user out of sight is what must not happen, whatever the layout and the screen.
describe.each(['plain', 'workbench', 'board'])('what records the user, in the %s layout', (theme) => {
  beforeEach(() => {
    for (const list of ['listTimeEntries', 'listOpenTasks', 'listAssignedTasks', 'listTasksById', 'listMyProjects', 'findLocalModelServers', 'findSystemAiSetup'] as const) {
      (api[list] as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    }
    api.getAssistantSettings.mockResolvedValue({ provider: 'openai-compatible', baseUrl: '', model: '', voice: null } as never);
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    localStorage.clear();
    themeId.set(theme);
    servers.set([{ id: '1', name: 'Dev', url: 'https://dev.local', apiToken: 'key', user: { id: 1, login: 'ana', firstname: 'Ana', lastname: 'K' } }]);
    activeServerId.set('1');
    serversRestored.set(true);
    timers.set([]);
    resetViews();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    themeId.set(null);
  });

  it.each(['dashboard', 'calendar', 'todo', 'assistant', 'settings', 'about'] as const)('is in sight on the %s screen', (view) => {
    openView(view);
    render(App);
    expect(screen.getByRole('region', { name: 'Plugins' })).toHaveTextContent('Activity tracking · Dev: Recording your activity on #12.');
  });
});
