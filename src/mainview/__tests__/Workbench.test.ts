import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { get } from 'svelte/store';
import App from '../App.svelte';
import type { RedmineIssue, RedmineTimeEntry } from '../../core/redmine/types';
import { redmineApi } from '../lib/api';
import { addDays, toDateKey } from '../lib/calendar';
import { credentialProblem, credentialsRestoring } from '../lib/credentials';
import { noteRedmineChange, noteTaskChange } from '../lib/data-changes';
import { serversRestored, storageProblem } from '../lib/persistence';
import { activeProject, activeServerId, projectSelection, servers } from '../lib/store';
import { themeId } from '../lib/theme';
import { activeView, openLogEntry, openTask, openViews, openView, resetViews } from '../lib/views';

vi.mock('../lib/api', () => ({
  redmineApi: {
    listTimeEntries: vi.fn(),
    listOpenTasks: vi.fn(),
    listAssignedTasks: vi.fn(),
    listTasksById: vi.fn(),
    listMyProjects: vi.fn(),
    getTask: vi.fn(),
    getLogEntry: vi.fn(),
    listTaskLogEntries: vi.fn(),
    listTaskOptions: vi.fn(),
    listTimeActivities: vi.fn(),
    createLogEntry: vi.fn(),
    updateLogEntry: vi.fn(),
    deleteLogEntry: vi.fn(),
    updateTask: vi.fn(),
    getDevPreviewStatus: vi.fn(),
    getAssistantSettings: vi.fn(),
    findLocalModelServers: vi.fn(),
    findSystemAiSetup: vi.fn(),
    loadAssistantKey: vi.fn(),
    getCredentialOptions: vi.fn(),
  },
}));

const api = vi.mocked(redmineApi);
const user = { id: 1, login: 'ana', firstname: 'Ana', lastname: 'K' };
const dev = { id: '1', name: 'Dev', url: 'https://dev.local', apiToken: 'key', user };
const today = toDateKey(new Date());
const shop = { id: 1, name: 'Shop' };
const docs = { id: 2, name: 'Docs' };

const issue = (id: number, subject: string, more: Partial<RedmineIssue> = {}): RedmineIssue => ({
  id,
  subject,
  project: shop,
  tracker: { id: 1, name: 'Bug' },
  status: { id: 1, name: 'New' },
  priority: { id: 2, name: 'Normal' },
  ...more,
});
const entry = (id: number, taskId: number, hours: number): RedmineTimeEntry => ({
  id,
  issue: { id: taskId },
  hours,
  spent_on: today,
  comments: '',
  project: shop,
  user: { id: 1, name: 'Ana K' },
  activity: { id: 8, name: 'Development' },
});

let tasks: RedmineIssue[];
let entries: RedmineTimeEntry[];

/** The width of the window, for the layout's media queries. */
function windowWidth(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: width >= Number(/min-width: (\d+)px/.exec(query)?.[1]),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** What was written counts as a change, as it does in lib/api.ts. */
const written = (change: () => void, note = noteRedmineChange) => async () => {
  change();
  note();
};

describe('the Workbench theme', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    windowWidth(1280);
    tasks = [
      issue(10, 'Payment fails', { due_date: addDays(today, -2) }),
      issue(11, 'Slow search', { due_date: today }),
      issue(12, 'Fix typo', { project: docs }),
    ];
    entries = [entry(1, 10, 2)];
    api.listAssignedTasks.mockImplementation(async (_access, scope) => tasks.filter((task) => !scope?.projectId || task.project.id === scope.projectId));
    api.listTimeEntries.mockImplementation(async (_access, range) => entries.filter((e) => e.spent_on >= range.from && e.spent_on <= range.to));
    api.listOpenTasks.mockResolvedValue([]);
    api.listTasksById.mockResolvedValue([]);
    api.listMyProjects.mockResolvedValue([docs, shop]);
    api.getTask.mockImplementation(async (_access, id) => ({ issue: { ...(tasks.find((task) => task.id === id) ?? issue(id, `Task ${id}`)) }, names: {} }) as never);
    api.listTaskLogEntries.mockResolvedValue([]);
    api.listTimeActivities.mockResolvedValue([{ id: 8, name: 'Development' }]);
    api.listTaskOptions.mockResolvedValue({
      statuses: [{ id: 1, name: 'New', closed: false }, { id: 2, name: 'In progress', closed: false }],
      priorities: [{ id: 2, name: 'Normal' }],
    });
    api.getAssistantSettings.mockResolvedValue({ provider: 'openai-compatible', baseUrl: '', model: '', voice: null } as never);
    api.findLocalModelServers.mockResolvedValue([]);
    api.findSystemAiSetup.mockResolvedValue([]);
    localStorage.clear();
    themeId.set('workbench');
    servers.set([dev]);
    activeServerId.set('1');
    projectSelection.set({});
    serversRestored.set(true);
    storageProblem.set(null);
    credentialProblem.set(null);
    credentialsRestoring.set(false);
    resetViews();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    themeId.set(null);
    window.location.hash = '';
  });

  const nav = () => within(screen.getByRole('navigation', { name: 'Main' }));

  it('starts on the day, with the time of the day and the tasks to log it on', async () => {
    const view = render(App);

    const day = within(await view.findByRole('region', { name: /^Today/ }));
    expect(await day.findByRole('button', { name: 'Payment fails' })).toBeInTheDocument();
    expect(day.getByText('of 8:00 logged', { exact: false })).toHaveTextContent('2:00 of 8:00 logged');
    expect(nav().getByRole('button', { name: 'Day' })).toHaveAttribute('aria-current', 'page');
    await vi.waitFor(() => expect(nav().getByRole('button', { name: /My work/ })).toHaveTextContent('3 open tasks'));
    expect(view.getByRole('button', { name: 'Log 0:30 on Fix typo' })).toBeInTheDocument();
    expect(view.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('logs time on a task with one click, and shows it in the day and beside the navigation', async () => {
    api.createLogEntry.mockImplementation(written(() => (entries = [...entries, entry(2, 11, 1)])));
    const view = render(App);
    await fireEvent.click(await view.findByRole('button', { name: 'Log 1:00 on Slow search' }));

    const day = within(view.getByRole('region', { name: /^Today/ }));
    expect(await day.findByRole('button', { name: 'Slow search' })).toBeInTheDocument();
    expect(await view.findByText('3:00', { selector: 'nav ~ div strong' })).toBeInTheDocument();
    // Logging time does not change the tasks, so they are not read again.
    expect(api.listAssignedTasks).toHaveBeenCalledTimes(1);
  });

  it('asks before it removes time', async () => {
    api.deleteLogEntry.mockImplementation(written(() => (entries = [])));
    const view = render(App);
    await fireEvent.click(await view.findByRole('button', { name: 'Remove the time on Payment fails' }));
    expect(api.deleteLogEntry).not.toHaveBeenCalled();
    await fireEvent.click(view.getByRole('button', { name: 'Remove' }));

    await vi.waitFor(() => expect(view.queryByRole('button', { name: 'Remove the time on Payment fails' })).not.toBeInTheDocument());
    expect(api.deleteLogEntry).toHaveBeenCalledExactlyOnceWith({ baseUrl: dev.url, apiKey: 'key' }, 1);
  });

  it('names the task of logged time that is not on the list of open tasks', async () => {
    entries = [entry(1, 77, 2)];
    api.listTasksById.mockResolvedValue([issue(77, 'Closed long ago')]);
    const view = render(App);
    expect(await view.findByRole('button', { name: 'Closed long ago' })).toBeInTheDocument();
  });

  it('shows the list by due date with the open task beside it, and comes back to that task', async () => {
    const view = render(App);
    await fireEvent.click(await nav().findByRole('button', { name: /My work/ }));
    const list = within(view.getByRole('region', { name: 'My tasks' }));
    expect(list.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent?.trim().split(/\s/)[0])).toEqual(['Overdue', 'Today', 'No']);
    expect(view.getByText('Choose a task to see it here.')).toBeInTheDocument();

    await fireEvent.click(list.getByRole('button', { name: /Slow search/ }));
    expect(await view.findByRole('heading', { level: 2, name: 'Slow search' })).toBeVisible();
    expect(list.getByRole('button', { name: /Slow search/ })).toHaveAttribute('aria-current', 'true');
    expect(nav().getByRole('button', { name: /My work/ })).toHaveAttribute('aria-current', 'page');

    await fireEvent.click(nav().getByRole('button', { name: 'Day' }));
    await fireEvent.click(nav().getByRole('button', { name: /My work/ }));
    expect(view.getByRole('heading', { level: 2, name: 'Slow search' })).toBeVisible();
    expect(api.getTask).toHaveBeenCalledTimes(1);
  });

  it('keeps what was typed in a task while another one is open', async () => {
    const view = render(App);
    openTask('1', 10);
    await fireEvent.input(await view.findByLabelText('What did you do?'), { target: { value: 'Half a sentence' } });
    openTask('1', 11);
    await view.findByRole('heading', { level: 2, name: 'Slow search' });
    openTask('1', 10);
    expect((view.getAllByLabelText('What did you do?') as HTMLInputElement[]).map((input) => input.value)).toContain('Half a sentence');
  });

  it('lets go of the task opened longest ago once many are open', async () => {
    tasks = Array.from({ length: 10 }, (_, index) => issue(index + 1, `Task ${index + 1}`));
    render(App);
    for (const task of tasks) openTask('1', task.id);
    expect(get(openViews)).toEqual(['dashboard', ...tasks.slice(2).map((task) => `task:1:${task.id}`)]);
    expect(get(activeView)).toBe('task:1:10');
  });

  it('opens any task by its number', async () => {
    const view = render(App);
    openView('todo');
    const list = within(await view.findByRole('region', { name: 'My tasks' }));
    await fireEvent.input(list.getByLabelText('Find a task'), { target: { value: '#99' } });
    await fireEvent.click(list.getByRole('button', { name: 'Open task #99' }));
    expect(get(activeView)).toBe('task:1:99');
  });

  it('changes the status in place, and says so when Redmine keeps the old one', async () => {
    api.updateTask.mockImplementationOnce(written(() => (tasks[0] = { ...tasks[0], status: { id: 2, name: 'In progress' } }), noteTaskChange));
    const view = render(App);
    openTask('1', 10);
    const status = (await view.findByLabelText('Status')) as HTMLSelectElement;
    await within(status).findByRole('option', { name: 'In progress' });

    await fireEvent.change(status, { target: { value: '2' } });
    expect(await view.findByText('The status is now In progress.')).toBeInTheDocument();
    expect(api.updateTask).toHaveBeenCalledWith({ baseUrl: dev.url, apiKey: 'key' }, 10, { statusId: 2 });
    expect(api.listAssignedTasks).toHaveBeenCalledTimes(2);

    api.updateTask.mockImplementationOnce(written(() => {}, noteTaskChange));
    await fireEvent.change(status, { target: { value: '1' } });
    expect(await view.findByText(/Redmine kept the status In progress/)).toBeInTheDocument();
    expect(status.value).toBe('2');
  });

  it('logs time from the box at the top of a task', async () => {
    const view = render(App);
    openTask('1', 10);
    const form = within(await view.findByRole('form', { name: 'Log time on #10' }));
    await vi.waitFor(() => expect(form.getByRole('button', { name: 'Log time' })).toBeEnabled());
    await fireEvent.click(form.getByRole('button', { name: '2:00' }));
    await fireEvent.input(form.getByLabelText('What did you do?'), { target: { value: 'Found it' } });
    await fireEvent.click(form.getByRole('button', { name: 'Log 2:00' }));
    expect(api.createLogEntry).toHaveBeenCalledWith(expect.anything(), { taskId: 10, spentOn: today, hours: 2, activityId: 8, comments: 'Found it' });
    expect(await form.findByText(/^Logged 2 h/)).toBeInTheDocument();
  });

  it('chooses a project from the navigation for the list and the day', async () => {
    const view = render(App);
    await fireEvent.click(await view.findByRole('button', { name: 'Docs' }));
    expect(get(activeProject)).toEqual(docs);
    await vi.waitFor(() => expect(view.queryByRole('button', { name: 'Log 0:30 on Slow search' })).not.toBeInTheDocument());
    expect(view.getByRole('button', { name: 'Log 0:30 on Fix typo' })).toBeInTheDocument();
    // The time of the day is all of it, whichever project is chosen.
    expect(view.getByRole('button', { name: 'Remove the time on Task #10' })).toBeInTheDocument();
  });

  it('asks for the sign-in where the work would be, once', async () => {
    servers.set([{ ...dev, apiToken: undefined }]);
    const view = render(App);
    expect(await view.findByRole('heading', { name: 'Sign in to Dev' })).toBeInTheDocument();
    openView('todo');
    await vi.waitFor(() => expect(view.getByRole('region', { name: 'My tasks' })).toBeVisible());
    expect(view.getAllByLabelText('Password')).toHaveLength(1);
    expect(api.listAssignedTasks).not.toHaveBeenCalled();
  });

  it('puts one thing at a time on a phone, with a way back to where the user came from', async () => {
    windowWidth(390);
    const view = render(App);
    expect(view.getByRole('combobox', { name: 'Project' })).toBeInTheDocument();
    await fireEvent.click(await within(await view.findByRole('region', { name: /^Today/ })).findByRole('button', { name: 'Payment fails' }));

    expect(await view.findByRole('heading', { level: 2, name: 'Payment fails' })).toBeVisible();
    expect(view.queryByRole('region', { name: 'My tasks' })).not.toBeInTheDocument();
    await vi.waitFor(() => expect(view.getByRole('region', { name: 'Open task' })).toHaveFocus());

    await fireEvent.click(view.getByRole('button', { name: '‹ Day' }));
    expect(get(activeView)).toBe('dashboard');
    await fireEvent.click(nav().getByRole('button', { name: 'My work' }));
    expect(view.getByRole('region', { name: 'My tasks' })).toBeVisible();
    expect(view.queryByRole('region', { name: 'Open task' })).not.toBeInTheDocument();
  });

  it('shows only its view in a window of its own', async () => {
    window.location.hash = '#view=task%3A1%3A10';
    const view = render(App);
    expect(await view.findByRole('heading', { level: 2, name: 'Payment fails' })).toBeVisible();
    expect(view.getByRole('button', { name: 'Move to main window' })).toBeInTheDocument();
    expect(view.queryByRole('navigation')).not.toBeInTheDocument();
    expect(api.listAssignedTasks).not.toHaveBeenCalled();

    api.getLogEntry.mockResolvedValue(entry(1, 10, 2));
    openLogEntry('1', 1);
    expect(await view.findByRole('heading', { level: 2, name: /Log entry/ })).toBeVisible();
    await fireEvent.click(view.getByRole('button', { name: 'Back' }));
    expect(view.getByRole('heading', { level: 2, name: 'Payment fails' })).toBeVisible();
  });

  it('is chosen in Settings, where the user can also go back to Plain', async () => {
    themeId.set(null);
    const view = render(App);
    openView('settings');
    await fireEvent.click(await view.findByRole('radio', { name: /Workbench/ }));
    expect(localStorage.getItem('gemiredmine.theme')).toBe('workbench');
    expect(view.queryByRole('tablist')).not.toBeInTheDocument();

    const hours = view.getByLabelText(/Hours in a working day/);
    await fireEvent.change(hours, { target: { value: '7.5' } });
    expect(await view.findByText('of 7:30', { exact: false, selector: 'nav ~ div span' })).toBeInTheDocument();
    await fireEvent.change(hours, { target: { value: '0' } });
    expect(hours).toHaveValue(7.5);

    await fireEvent.click(view.getByRole('radio', { name: /Plain/ }));
    expect(await view.findByRole('tab', { name: 'Settings' })).toHaveAttribute('aria-selected', 'true');
  });
});
