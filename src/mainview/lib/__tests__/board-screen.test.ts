import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RedmineIssue } from '../../../core/redmine/types';
import { redmineApi } from '../api';
import { boardColumns, createBoardScreen } from '../board-screen';

vi.mock('../api', () => ({
  redmineApi: { listAssignedTasks: vi.fn(), listTaskOptions: vi.fn(), listTasksById: vi.fn(), updateTask: vi.fn() },
}));

const api = vi.mocked(redmineApi);
const server = { id: 's1', name: 'Dev', url: 'https://dev.local', apiToken: 'key' };
const other = { id: 's2', name: 'Other', url: 'https://other.local', apiToken: 'key2' };
const NEW = { id: 1, name: 'New', closed: false };
const DOING = { id: 2, name: 'In progress', closed: false };
const CLOSED = { id: 5, name: 'Closed', closed: true };
const statuses = [NEW, DOING, CLOSED];

const issue = (id: number, status = NEW, due_date?: string): RedmineIssue => ({
  id,
  subject: `Task ${id}`,
  project: { id: 1, name: 'Shop' },
  tracker: { id: 1, name: 'Bug' },
  status: { id: status.id, name: status.name },
  priority: { id: 2, name: 'Normal' },
  due_date,
});

/** A promise that the test settles. */
function held<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => (resolve = yes));
  return { promise, resolve };
}

describe('boardColumns', () => {
  it('keeps the order of the server, and puts what is due soonest first', () => {
    const columns = boardColumns(statuses, [issue(1), issue(2, NEW, '2027-01-05'), issue(3, NEW, '2027-01-02'), issue(4, DOING)]);
    expect(columns.map(({ status, tasks }) => [status.name, tasks.map(({ id }) => id)])).toEqual([
      ['New', [3, 2, 1]],
      ['In progress', [4]],
      ['Closed', []],
    ]);
  });

  it('gives a status that the server did not list a column of its own', () => {
    expect(boardColumns([NEW], [issue(4, DOING)]).map(({ status }) => status)).toEqual([NEW, DOING]);
  });
});

describe('the board', () => {
  let board: ReturnType<typeof createBoardScreen>;
  const at = (name: string) => get(board.columns).find(({ status }) => status.name === name)?.tasks.map(({ id }) => id);
  const task = (id: number) => get(board.columns).flatMap(({ tasks }) => tasks).find((one) => one.id === id)!;

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listAssignedTasks.mockResolvedValue([issue(1), issue(2)]);
    api.listTaskOptions.mockResolvedValue({ statuses, priorities: [] });
    api.updateTask.mockResolvedValue(undefined);
    board = createBoardScreen();
    await board.show(server);
  });

  it('shows a move at once, and keeps it until the tasks are loaded again', async () => {
    api.listTasksById.mockResolvedValue([issue(1, DOING)]);
    const moving = board.move(task(1), DOING);
    expect(at('In progress')).toEqual([1]);
    await moving;
    expect(at('In progress')).toEqual([1]);
    expect(get(board.moved)).toMatchObject({ task: { id: 1 }, from: NEW, to: DOING });

    api.listAssignedTasks.mockResolvedValue([issue(1, DOING), issue(2)]);
    await board.show(server);
    expect(at('In progress')).toEqual([1]);
    expect(get(board.placed)).toEqual({});
    expect(api.listTaskOptions).toHaveBeenCalledTimes(1);
  });

  it('puts the task back when Redmine refuses', async () => {
    api.updateTask.mockRejectedValue(new Error('Forbidden'));
    await board.move(task(1), DOING);
    expect(at('New')).toEqual([1, 2]);
    expect(get(board.saveError)).toBe('“Task 1” was not moved: Forbidden');
    expect(get(board.moved)).toBeNull();
  });

  it('tells when Redmine kept the old status without a word', async () => {
    api.listTasksById.mockResolvedValue([issue(1)]);
    await board.move(task(1), DOING);
    await board.show(server);
    expect(at('New')).toEqual([1, 2]);
    expect(get(board.saveError)).toBe('Redmine kept “Task 1” in New. Your role may not allow this change.');
  });

  it('takes a move back even before the tasks have been loaded again', async () => {
    api.listTasksById.mockResolvedValueOnce([issue(1, CLOSED)]).mockResolvedValueOnce([issue(1)]);
    await board.move(task(1), CLOSED);

    const sent = held<void>();
    api.updateTask.mockReturnValueOnce(sent.promise);
    const undoing = board.undo();
    expect(at('New')).toEqual([1, 2]);
    // The list that the first move asked for comes in while the second is on its way: it does not end the second.
    api.listAssignedTasks.mockResolvedValue([issue(1, DOING), issue(2)]);
    await board.show(server);
    expect(at('New')).toEqual([1, 2]);
    sent.resolve();
    await undoing;
    expect(api.updateTask).toHaveBeenLastCalledWith({ baseUrl: server.url, apiKey: 'key' }, 1, { statusId: 1 });
  });

  it('sends one move of a task at a time', async () => {
    const sent = held<void>();
    api.updateTask.mockReturnValueOnce(sent.promise);
    api.listTasksById.mockResolvedValue([issue(1, DOING)]);
    const moving = board.move(task(1), DOING);
    await board.move(task(1), CLOSED);
    expect(api.updateTask).toHaveBeenCalledTimes(1);
    sent.resolve();
    await moving;
  });

  it('never shows the tasks, a move or an error of one server on another', async () => {
    const sent = held<void>();
    api.updateTask.mockReturnValueOnce(sent.promise);
    api.listTasksById.mockResolvedValue([issue(1)]);
    const moving = board.move(task(1), DOING);
    const answer = held<RedmineIssue[]>();
    api.listAssignedTasks.mockReturnValueOnce(answer.promise);
    const showing = board.show(other);
    expect(get(board.columns)).toEqual([]);
    answer.resolve([issue(1)]);
    await showing;
    sent.resolve();
    await moving;
    expect(at('New')).toEqual([1]);
    expect(get(board.saveError)).toBe('');
    expect(get(board.moved)).toBeNull();
  });
});
