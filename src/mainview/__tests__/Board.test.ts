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
import { activeServerId, projectSelection, servers } from '../lib/store';
import { themeId } from '../lib/theme';
import { activeView, openView, resetViews } from '../lib/views';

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
const NEW = { id: 1, name: 'New', closed: false };
const IN_PROGRESS = { id: 2, name: 'In progress', closed: false };
const RESOLVED = { id: 3, name: 'Resolved', closed: false };
const CLOSED = { id: 5, name: 'Closed', closed: true };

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

/** Every task of the user, closed ones as well */
let all: RedmineIssue[];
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

describe('the Board theme', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    windowWidth(1280);
    all = [
      issue(10, 'Payment fails', { due_date: addDays(today, -2) }),
      issue(11, 'Slow search', { due_date: today }),
      issue(12, 'Fix typo', { project: docs, status: IN_PROGRESS }),
    ];
    entries = [entry(1, 10, 2)];
    api.listAssignedTasks.mockImplementation(async (_access, scope) =>
      all.filter((task) => task.status.id !== CLOSED.id && (!scope?.projectId || task.project.id === scope.projectId))
    );
    api.listTimeEntries.mockImplementation(async (_access, range) => entries.filter((e) => e.spent_on >= range.from && e.spent_on <= range.to));
    api.listOpenTasks.mockResolvedValue([]);
    // Redmine takes every move, and leaves closed tasks out of the open ones.
    api.updateTask.mockImplementation(async (_access, id, { statusId }) => {
      const status = [NEW, IN_PROGRESS, RESOLVED, CLOSED].find((one) => one.id === statusId)!;
      written(() => (all = all.map((task) => (task.id === id ? { ...task, status } : task))), noteTaskChange)();
    });
    api.listTasksById.mockImplementation(async (_access, ids) => all.filter((task) => ids.includes(task.id)));
    api.listMyProjects.mockResolvedValue([docs, shop]);
    api.getTask.mockImplementation(async (_access, id) => ({ issue: { ...(all.find((task) => task.id === id) ?? issue(id, `Task ${id}`)) }, names: {} }) as never);
    api.listTaskLogEntries.mockResolvedValue([]);
    api.listTimeActivities.mockResolvedValue([{ id: 8, name: 'Development' }]);
    api.listTaskOptions.mockResolvedValue({
      statuses: [NEW, IN_PROGRESS, RESOLVED, CLOSED],
      priorities: [{ id: 2, name: 'Normal' }],
    });
    api.getAssistantSettings.mockResolvedValue({ provider: 'openai-compatible', baseUrl: '', model: '', voice: null } as never);
    api.findLocalModelServers.mockResolvedValue([]);
    api.findSystemAiSetup.mockResolvedValue([]);
    localStorage.clear();
    themeId.set('board');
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
  const column = (name: string) => within(screen.getByRole('region', { name }));
  const cards = (name: string) => column(name).getAllByRole('listitem').map((card) => within(card).getAllByRole('button')[0].textContent);

  /** Moves a card with its button, as a keyboard user does. */
  async function moveTo(title: string, status: string | RegExp) {
    await fireEvent.click(await screen.findByRole('button', { name: `Move ${title}` }));
    await fireEvent.click(within(screen.getByRole('group', { name: `Move ${title} to` })).getByRole('button', { name: status }));
  }

  /** Drags a card onto a column with the mouse. The page has no layout here, so the test says what is under the pointer. */
  async function dragTo(title: string, name: string, type = 'mouse') {
    const card = screen.getByRole('button', { name: title }).closest('li')!;
    document.elementFromPoint = () => screen.getByRole('region', { name });
    const at = (x: number) => ({ pointerId: 1, button: 0, pointerType: type, clientX: x, clientY: 10 });
    await fireEvent(card, new PointerEvent('pointerdown', { bubbles: true, ...at(10) }));
    await fireEvent(window, new PointerEvent('pointermove', at(200)));
    await fireEvent(window, new PointerEvent('pointerup', at(200)));
    // A browser follows it with a click on what is still in the page, except after a finger that scrolled.
    if (type === 'mouse') await fireEvent.click(card.isConnected ? card : document.body);
  }

  it('shows the open tasks in a column for each status, the ones due first at the top', async () => {
    const view = render(App);
    await view.findByRole('button', { name: 'Payment fails' });
    expect(cards('New')).toEqual(['Payment fails', 'Slow search']);
    expect(cards('In progress')).toEqual(['Fix typo']);
    expect(column('New').getByText('2 days late')).toBeInTheDocument();
    // Without a task, or for closing one, a status is there only to drop a card on.
    expect(column('Resolved').queryByRole('list')).not.toBeInTheDocument();
    expect(column('Closed').queryByRole('list')).not.toBeInTheDocument();
    expect(view.getByText('3 open tasks')).toBeInTheDocument();
    expect(nav().getByRole('button', { name: 'Board' })).toHaveAttribute('aria-current', 'page');
    expect(view.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('moves a card with its button, keeps the keyboard on it, and takes the move back', async () => {
    const view = render(App);
    await moveTo('Slow search', 'In progress');
    expect(api.updateTask).toHaveBeenCalledExactlyOnceWith({ baseUrl: dev.url, apiKey: 'key' }, 11, { statusId: 2 });
    expect(await view.findByText('“Slow search” is now In progress.')).toBeInTheDocument();
    expect(cards('In progress')).toEqual(['Slow search', 'Fix typo']);
    expect(view.getByRole('button', { name: 'Slow search' })).toHaveFocus();

    await fireEvent.click(view.getByRole('button', { name: 'Undo' }));
    expect(await view.findByText('“Slow search” is now New.')).toBeInTheDocument();
    expect(cards('New')).toEqual(['Payment fails', 'Slow search']);
  });

  it('closes a task, and brings it back with Undo', async () => {
    const view = render(App);
    await moveTo('Slow search', /^Closed/);
    expect(await view.findByText('“Slow search” is now Closed.')).toBeInTheDocument();
    expect(view.queryByRole('button', { name: 'Slow search' })).not.toBeInTheDocument();
    expect(view.getByText('2 open tasks')).toBeInTheDocument();
    expect(view.getByText('“Slow search” is now Closed.').parentElement).toHaveFocus();

    await fireEvent.click(view.getByRole('button', { name: 'Undo' }));
    expect(await view.findByRole('button', { name: 'Slow search' })).toBeInTheDocument();
  });

  it('moves a card that is dragged to another column, and does not open it', async () => {
    const view = render(App);
    await view.findByRole('button', { name: 'Slow search' });
    await dragTo('Slow search', 'Resolved');
    expect(await view.findByText('“Slow search” is now Resolved.')).toBeInTheDocument();
    expect(cards('Resolved')).toEqual(['Slow search']);
    expect(get(activeView)).toBe('dashboard');
  });

  it('leaves a card where it is when it is dropped on its own column, or dragged with a finger', async () => {
    const view = render(App);
    await view.findByRole('button', { name: 'Slow search' });
    await dragTo('Slow search', 'New');
    await dragTo('Slow search', 'Resolved', 'touch');
    expect(api.updateTask).not.toHaveBeenCalled();
  });

  it('puts a card back and says why when the role does not allow the status', async () => {
    api.updateTask.mockImplementation(written(() => {}, noteTaskChange));
    const view = render(App);
    await moveTo('Slow search', 'Resolved');
    expect(await view.findByRole('alert')).toHaveTextContent('Redmine kept “Slow search” in New. Your role may not allow this change.');
    expect(cards('New')).toEqual(['Payment fails', 'Slow search']);
  });

  it('logs half an hour on a card with one click', async () => {
    api.createLogEntry.mockImplementation(written(() => (entries = [...entries, entry(2, 11, 0.5)])));
    const view = render(App);
    await fireEvent.click(await view.findByRole('button', { name: 'Log 0:30 on Slow search' }));
    expect(await view.findByText('0:30 today')).toBeInTheDocument();
    expect(view.getByText('2:30')).toBeInTheDocument();
    expect(get(activeView)).toBe('dashboard');
  });

  it('opens a task beside the board, and closes it', async () => {
    const view = render(App);
    await fireEvent.click(await view.findByRole('button', { name: 'Slow search' }));
    const pane = within(view.getByRole('region', { name: 'Open task' }));
    expect(await pane.findByRole('heading', { name: 'Slow search' })).toBeInTheDocument();
    expect(view.getByRole('button', { name: 'Slow search' })).toHaveAttribute('aria-current', 'true');
    // What is changed in the task shows on the board.
    await fireEvent.change(await pane.findByRole('combobox', { name: /Status/ }), { target: { value: '2' } });
    await vi.waitFor(() => expect(cards('In progress')).toEqual(['Slow search', 'Fix typo']));

    await fireEvent.click(pane.getByRole('button', { name: 'Close' }));
    expect(view.queryByRole('region', { name: 'Open task' })).not.toBeInTheDocument();
    expect(get(activeView)).toBe('dashboard');
  });

  it('finds tasks without folding the columns away, and offers the number of a task that is not on the board', async () => {
    const view = render(App);
    await view.findByRole('button', { name: 'Slow search' });
    const search = view.getByRole('searchbox', { name: 'Find a task' });
    await fireEvent.input(search, { target: { value: 'pay' } });
    expect(view.getByText('1 of 3 open tasks')).toBeInTheDocument();
    expect(column('In progress').getByRole('list')).toBeInTheDocument();
    await fireEvent.input(search, { target: { value: '#77' } });
    await fireEvent.click(view.getByRole('button', { name: 'Open task #77' }));
    expect(get(activeView)).toBe('task:1:77');
  });

  it('says so when the statuses cannot be loaded, and still shows every task', async () => {
    api.listTaskOptions.mockRejectedValueOnce(new Error('Server is down'));
    const view = render(App);
    expect(await view.findByRole('alert')).toHaveTextContent('Tasks cannot be moved, because the statuses of Dev could not be loaded: Server is down');
    expect(cards('New')).toEqual(['Payment fails', 'Slow search']);
    expect(view.queryByRole('button', { name: 'Move Slow search' })).not.toBeInTheDocument();
    await fireEvent.click(view.getByRole('button', { name: 'Try again' }));
    expect(await view.findByRole('button', { name: 'Move Slow search' })).toBeInTheDocument();
  });

  it('shows the board where another theme has its to-do list', async () => {
    const view = render(App);
    openView('todo');
    expect(await view.findByRole('button', { name: 'Slow search' })).toBeVisible();
    expect(nav().getByRole('button', { name: 'Board' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows one status at a time on a phone, and an open task in its place', async () => {
    windowWidth(390);
    const view = render(App);
    expect(await view.findByRole('button', { name: 'New 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(view.queryByRole('button', { name: 'Fix typo' })).not.toBeInTheDocument();
    await fireEvent.click(view.getByRole('button', { name: 'Resolved 0' }));
    expect(view.getByText('No tasks in Resolved.')).toBeInTheDocument();
    await fireEvent.click(view.getByRole('button', { name: 'In progress 1' }));

    await fireEvent.click(view.getByRole('button', { name: 'Fix typo' }));
    expect(view.queryByRole('button', { name: 'In progress 1' })).not.toBeInTheDocument();
    await fireEvent.click(view.getByRole('button', { name: '‹ Board' }));
    expect(view.getByRole('button', { name: 'In progress 1' })).toHaveAttribute('aria-pressed', 'true');
  });
});
