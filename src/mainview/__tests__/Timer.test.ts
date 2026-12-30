import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { get } from 'svelte/store';
import App from '../App.svelte';
import { redmineApi } from '../lib/api';
import { toDateKey } from '../lib/calendar';
import { serversRestored } from '../lib/persistence';
import { activeServerId, servers } from '../lib/store';
import { themeId } from '../lib/theme';
import { reviewing, startTimer, timers, type TaskTimer } from '../lib/timers';
import { activeView, openTask, openView, resetViews } from '../lib/views';

vi.mock('../lib/api', () => ({ redmineApi: new Proxy({} as Record<string, unknown>, { get: (api, name: string) => (api[name] ??= vi.fn()) }) }));

const api = vi.mocked(redmineApi);
const dev = { id: '1', name: 'Dev', url: 'https://dev.local', apiToken: 'key', user: { id: 1, login: 'ana', firstname: 'Ana', lastname: 'K' } };
const MINUTE = 60_000;
const ago = (minutes: number) => Date.now() - minutes * MINUTE;
const timer = (taskId: number, more: Partial<TaskTimer> = {}): TaskTimer => ({
  serverId: '1',
  taskId,
  subject: `Task ${taskId}`,
  running: false,
  startedAt: ago(100),
  counted: 90 * MINUTE,
  ...more,
});

const bar = () => within(screen.getByRole('region', { name: 'Timers' }));

// The timer has to work in every layout: the bar in each frame, and the control and the form of each task view.
describe.each(['plain', 'workbench', 'board'])('the timer in the %s layout', (theme) => {
  beforeEach(() => {
    vi.resetAllMocks();
    const none = [] as never[];
    for (const list of ['listTimeEntries', 'listOpenTasks', 'listAssignedTasks', 'listTasksById', 'listMyProjects', 'listTaskLogEntries', 'findLocalModelServers', 'findSystemAiSetup'] as const) {
      (api[list] as ReturnType<typeof vi.fn>).mockResolvedValue(none);
    }
    api.getTask.mockImplementation(async (_access, id) => ({
      issue: { id, subject: `Task ${id}`, project: { id: 1, name: 'Shop' }, tracker: { id: 1, name: 'Bug' }, status: { id: 1, name: 'New' }, priority: { id: 2, name: 'Normal' } },
      names: {},
    }) as never);
    api.listTimeActivities.mockResolvedValue([{ id: 8, name: 'Development' }]);
    api.getAssistantSettings.mockResolvedValue({ provider: 'openai-compatible', baseUrl: '', model: '', voice: null } as never);
    api.listTaskOptions.mockResolvedValue({ statuses: [], priorities: [] });
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    localStorage.clear();
    themeId.set(theme);
    servers.set([dev]);
    activeServerId.set('1');
    serversRestored.set(true);
    timers.set([]);
    reviewing.set(null);
    resetViews();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    themeId.set(null);
    timers.set([]);
  });

  const pick = () => within(screen.getByRole('region', { name: 'Start a timer' }));
  const mine = (id: number, subject: string, due_date?: string) =>
    ({ id, subject, due_date, project: { id: 1, name: 'Shop' }, tracker: { id: 1, name: 'Bug' }, status: { id: 1, name: 'New' }, priority: { id: 2, name: 'Normal' } }) as never;

  it.each(['dashboard', 'calendar', 'todo', 'assistant', 'settings', 'about'] as const)('starts on a task from the %s screen, without leaving it', async (view) => {
    api.listAssignedTasks.mockResolvedValue([mine(3, 'Write the docs', '2026-01-01'), mine(4, 'Fix the login')]);
    api.listTimeEntries.mockResolvedValue([{ id: 1, issue: { id: 4 }, hours: 1, spent_on: toDateKey(new Date()), project: { id: 1, name: 'Shop' }, activity: { id: 8, name: 'Development' }, user: { id: 1, name: 'Ana' } }]);
    openView(view);
    render(App);
    await fireEvent.click(bar().getByRole('button', { name: 'Start a timer' }));
    expect(pick().getByRole('searchbox')).toHaveFocus();
    // The task that time was logged on lately comes before the one that is due.
    await waitFor(() => expect(pick().getAllByRole('listitem').map((item) => item.textContent)).toEqual([expect.stringContaining('Fix the login'), expect.stringContaining('Write the docs')]));

    await fireEvent.click(pick().getByRole('button', { name: /Write the docs/ }));

    expect(get(timers)).toEqual([expect.objectContaining({ taskId: 3, subject: 'Write the docs', running: true })]);
    expect(screen.queryByRole('region', { name: 'Start a timer' })).not.toBeInTheDocument();
    expect(get(activeView)).toBe(view);
  });

  it('starts and stops with Control+Shift+S', async () => {
    api.listAssignedTasks.mockResolvedValue([mine(3, 'Write the docs'), mine(4, 'Fix the login')]);
    render(App);
    const shortcut = () => fireEvent.keyDown(window, { key: 'S', ctrlKey: true, shiftKey: true });
    await shortcut();
    await waitFor(() => expect(pick().getAllByRole('listitem')).toHaveLength(2));
    await fireEvent.input(pick().getByRole('searchbox'), { target: { value: 'login' } });
    await fireEvent.submit(pick().getByRole('searchbox').closest('form')!);
    expect(get(timers)[0]).toMatchObject({ taskId: 4, running: true });

    await shortcut();
    expect(get(timers)[0].running).toBe(false);
    expect(get(activeView)).toBe('task:1:4');
  });

  it('starts on any task by its number, and on none that is not there', async () => {
    render(App);
    await fireEvent.click(bar().getByRole('button', { name: 'Start a timer' }));
    await fireEvent.input(pick().getByRole('searchbox'), { target: { value: '#99' } });
    await fireEvent.click(pick().getByRole('button', { name: 'Start on task #99' }));
    expect(await pick().findByText('There is no task #99 that you can see.')).toBeInTheDocument();
    expect(get(timers)).toEqual([]);

    api.listTasksById.mockResolvedValue([mine(99, 'Not mine')]);
    await fireEvent.click(pick().getByRole('button', { name: 'Start on task #99' }));
    await waitFor(() => expect(get(timers)).toEqual([expect.objectContaining({ taskId: 99, subject: 'Not mine', running: true })]));
  });

  it('closes the choice of a task with Escape and with a click elsewhere', async () => {
    render(App);
    const open = bar().getByRole('button', { name: 'Start a timer' });
    await fireEvent.click(open);
    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Start a timer' })).not.toBeInTheDocument();
    expect(open).toHaveFocus();
    await fireEvent.click(open);
    await fireEvent.click(document.body);
    expect(screen.queryByRole('region', { name: 'Start a timer' })).not.toBeInTheDocument();
  });

  it('is there in a window of its own too', async () => {
    window.location.hash = '#view=calendar';
    render(App);
    expect(bar().getByRole('button', { name: 'Start a timer' })).toBeInTheDocument();
    window.location.hash = '';
  });

  const form = (taskId = 42) => screen.findByRole('form', { name: `Log time on #${taskId}` });

  it('starts on a task, stops into its form, and is gone once the time is logged', async () => {
    api.createLogEntry.mockResolvedValue(undefined);
    openTask('1', 42);
    render(App);
    await fireEvent.click(await screen.findByRole('button', { name: 'Start timer' }));
    expect(bar().getByRole('timer')).toHaveTextContent('0:00:00');

    timers.update(([running]) => [{ ...running, startedAt: ago(95) }]);
    await fireEvent.click(screen.getByRole('button', { name: 'Stop timer' }));

    const fields = within(await form());
    expect(fields.getByLabelText('Hours')).toHaveValue('1:35');
    expect(fields.getByText(/From the timer, last started/)).toBeInTheDocument();
    await fields.findByRole('option', { name: 'Development' });
    expect(api.createLogEntry).not.toHaveBeenCalled();

    await fireEvent.submit(await form());

    await waitFor(() => expect(bar().getByText('No timer is running')).toBeInTheDocument());
    expect(api.createLogEntry).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      taskId: 42,
      spentOn: toDateKey(new Date(ago(95))),
      hours: 1.5833,
      activityId: 8,
      comments: '',
    });
    expect(fields.getByLabelText('Hours')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Start timer' })).toBeInTheDocument();
  });

  it('keeps the time when it could not be logged', async () => {
    api.createLogEntry.mockRejectedValue(new Error('403 Forbidden'));
    timers.set([timer(42)]);
    openTask('1', 42);
    render(App);
    const fields = within(await form());
    await fields.findByRole('option', { name: 'Development' });

    await fireEvent.submit(await form());

    expect(await screen.findByText(/could not be logged: 403 Forbidden/)).toBeInTheDocument();
    expect(fields.getByLabelText('Hours')).toHaveValue('1:30');
    expect(get(timers)).toHaveLength(1);
  });

  it('stops from any screen, and opens the task it runs on', async () => {
    startTimer({ serverId: '1', taskId: 42, subject: 'Task 42' });
    openView('settings');
    render(App);

    await fireEvent.click(bar().getByRole('button', { name: 'Stop the timer on #42 Task 42' }));

    expect(get(activeView)).toBe('task:1:42');
    expect(within(await form()).getByLabelText('Hours')).toHaveValue('0:01');
  });

  it('takes its hours out of the form when it goes on, but not the hours the user typed', async () => {
    timers.set([timer(42)]);
    openTask('1', 42);
    render(App);
    const hours = within(await form()).getByLabelText('Hours');
    await fireEvent.click(screen.getByRole('button', { name: 'Continue timer' }));
    expect(hours).toHaveValue('');

    await fireEvent.click(screen.getByRole('button', { name: 'Stop timer' }));
    expect(hours).toHaveValue('1:30');
    await fireEvent.input(hours, { target: { value: '1:15' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Continue timer' }));
    expect(hours).toHaveValue('1:15');
  });

  it('shows the timer started last, and the others on request', async () => {
    timers.set([timer(42, { running: true, startedAt: Date.now() }), timer(7), timer(8)]);
    render(App);
    expect(bar().getAllByRole('listitem')).toHaveLength(1);

    await fireEvent.click(bar().getByRole('button', { name: '2 more to log' }));
    expect(bar().getAllByRole('listitem')).toHaveLength(3);

    await fireEvent.click(bar().getByRole('button', { name: 'Log the time on #7 Task 7' }));
    expect(within(await form(7)).getByLabelText('Hours')).toHaveValue('1:30');
    expect(get(timers)[0]).toMatchObject({ taskId: 42, running: true });
  });

  it('discards a timer only after asking', async () => {
    timers.set([timer(42)]);
    render(App);
    await fireEvent.click(bar().getByRole('button', { name: 'Discard the time on #42 Task 42' }));
    await fireEvent.click(bar().getByRole('button', { name: 'Keep' }));
    expect(get(timers)).toHaveLength(1);

    await fireEvent.click(bar().getByRole('button', { name: 'Discard the time on #42 Task 42' }));
    await fireEvent.click(bar().getByRole('button', { name: 'Discard' }));
    expect(bar().getByText('No timer is running')).toBeInTheDocument();
  });

  it('still shows the time of a task whose server was removed', async () => {
    timers.set([timer(42, { serverId: 'gone' })]);
    render(App);
    expect(bar().getByRole('timer')).toHaveTextContent('1:30:00');
    expect(bar().getByText('(its server was removed)')).toBeInTheDocument();
    expect(within(bar().getByRole('listitem')).getAllByRole('button').map((button) => button.textContent)).toEqual(['Discard']);
  });
});
