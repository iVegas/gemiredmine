import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import PluginNotices from '../components/PluginNotices.svelte';
import PluginSettings from '../components/PluginSettings.svelte';
import { redmineApi } from '../lib/api';
import { inputActivityProblem } from '../lib/input-activity';
import { startPluginHost } from '../lib/plugin-host';
import { activeServerId, servers } from '../lib/store';
import { startTimer, timers } from '../lib/timers';
import { activeView } from '../lib/views';

vi.mock('../lib/api', () => ({
  redmineApi: {
    getServerFeatures: vi.fn(),
    postToServerFeature: vi.fn(),
    getPluginChoices: vi.fn(),
    savePluginChoices: vi.fn(),
    loadPluginData: vi.fn(),
    savePluginData: vi.fn(),
    deletePluginData: vi.fn(),
    recordDiagnostic: vi.fn(),
  },
}));
vi.mock('../lib/bridge', async (original) => ({ ...(await original<object>()), hasDesktopBackend: () => true, hasWindowLayer: () => false }));
vi.mock('../lib/window-transport', async (original) => ({ ...(await original<object>()), currentLabel: () => 'main' }));
vi.mock('../lib/input-activity', () => ({
  inputActivityProblem: vi.fn(async () => null),
  startInputActivity: vi.fn(async () => {}),
  stopInputActivity: vi.fn(async () => null),
}));

const api = vi.mocked(redmineApi);
let stopHost = () => {};
const box = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /Activity tracking/ });

beforeEach(() => {
  for (const method of Object.values(api)) vi.mocked(method as () => Promise<unknown>).mockReset().mockResolvedValue(undefined);
  api.getPluginChoices.mockResolvedValue({});
  api.loadPluginData.mockResolvedValue(null);
  api.getServerFeatures.mockResolvedValue({ activity_tracking: { version: 1, available: true, reason: null } });
  vi.mocked(inputActivityProblem).mockResolvedValue(null);
  servers.set([{ id: 'work', name: 'Work', url: 'https://work.example', apiToken: 'key' }]);
  activeServerId.set('work');
  timers.set([]);
  stopHost = startPluginHost();
});
afterEach(() => stopHost());

describe('the plugins in the settings', () => {
  it('has activity tracking, off, with what it records, where the server supports it', async () => {
    render(PluginSettings);

    await waitFor(() => expect(box()).toBeEnabled());
    expect(box()).not.toBeChecked();
    expect(screen.getByText(/Never which keys you press/)).toBeInTheDocument();
  });

  it('cannot be turned on where the server does not support it, and says why', async () => {
    api.getServerFeatures.mockResolvedValue({});
    render(PluginSettings);

    expect(await screen.findByText(/Work does not support this/)).toBeInTheDocument();
    expect(box()).toBeDisabled();

    api.getServerFeatures.mockResolvedValue({ activity_tracking: { version: 1, available: true, reason: null } });
    await fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(box()).toBeEnabled());
  });

  it('stays off when the change could not be kept', async () => {
    api.savePluginChoices.mockRejectedValue(new Error('disk full'));
    render(PluginSettings);
    await waitFor(() => expect(box()).toBeEnabled());

    await fireEvent.click(box());

    expect(await screen.findByRole('alert')).toHaveTextContent('disk full');
    expect(box()).not.toBeChecked();
  });
});

describe('the line above the user\'s work', () => {
  it('is there while activity is recorded, and only then', async () => {
    render(PluginSettings);
    render(PluginNotices);
    await waitFor(() => expect(box()).toBeEnabled());
    await fireEvent.click(box());
    await waitFor(() => expect(screen.getByText(/Nothing is recorded until you start the timer/)).toBeInTheDocument());
    expect(screen.queryByRole('region', { name: 'Plugins', hidden: false })?.querySelector('ul li button')).toBeFalsy();

    startTimer({ serverId: 'work', taskId: 12, subject: 'Fix login' });
    const details = await screen.findByRole('button', { name: 'Details of Activity tracking for Work' });
    const line = details.closest('li') as HTMLElement;
    expect(within(line).getByRole('status')).toHaveTextContent('Activity tracking · Work: Recording your activity on #12.');
    await fireEvent.click(details);
    let view = '';
    activeView.subscribe((value) => (view = value))();
    expect(view).toBe('settings');

    await fireEvent.click(box());
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Details of Activity tracking for Work' })).not.toBeInTheDocument());
    expect(api.deletePluginData).toHaveBeenCalledWith('activity-tracking', 'work');
  });
});
