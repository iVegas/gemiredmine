import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RedmineTimeEntry } from '../../../core/redmine/types';
import { redmineApi } from '../api';
import { createDayScreen, createTaskTitles, likelyActivity } from '../day-screen';

vi.mock('../api', () => ({
  redmineApi: {
    listTimeEntries: vi.fn(),
    listTimeActivities: vi.fn(),
    listTasksById: vi.fn(),
    createLogEntry: vi.fn(),
    updateLogEntry: vi.fn(),
    deleteLogEntry: vi.fn(),
  },
}));

const api = vi.mocked(redmineApi);
const server = { id: 's1', name: 'Dev', url: 'https://dev.local', apiToken: 'key' };
const access = { baseUrl: 'https://dev.local', apiKey: 'key' };
const DAY = '2026-12-23';
const development = { id: 8, name: 'Development' };
const testing = { id: 10, name: 'Testing' };

const entry = (id: number, taskId: number, hours: number, more: Partial<RedmineTimeEntry> = {}): RedmineTimeEntry => ({
  id,
  issue: { id: taskId },
  hours,
  spent_on: DAY,
  comments: 'Work',
  project: { id: 1, name: 'Shop' },
  user: { id: 1, name: 'Ana' },
  activity: development,
  ...more,
});

/** A promise that the test settles. */
function held() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

describe('the Day screen', () => {
  let screen: ReturnType<typeof createDayScreen>;
  const load = () => screen.show(server, '2026-12-21', '2026-12-27');
  const hours = () => get(screen.entries).map((shown) => [shown.id, shown.hours]);

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listTimeEntries.mockResolvedValue([entry(1, 5, 2)]);
    api.listTimeActivities.mockResolvedValue([development, testing]);
    screen = createDayScreen();
    await load();
  });

  it('shows a click at once, and sends the clicks made meanwhile as one change', async () => {
    const first = held();
    api.updateLogEntry.mockReturnValueOnce(first.promise);

    const saving = screen.setHours(get(screen.entries)[0], 2.5);
    void screen.setHours(get(screen.entries)[0], 3);
    void screen.setHours(get(screen.entries)[0], 3.5);
    expect(hours()).toEqual([[1, 3.5]]);
    expect(api.updateLogEntry).toHaveBeenCalledTimes(1);

    first.resolve();
    await saving;
    expect(api.updateLogEntry.mock.calls.map(([, , changes]) => changes)).toEqual([
      { spentOn: DAY, hours: 2.5, activityId: 8, comments: 'Work' },
      { spentOn: DAY, hours: 3.5, activityId: 8, comments: 'Work' },
    ]);

    // From the next load on, Redmine's own value counts.
    expect(hours()).toEqual([[1, 3.5]]);
    api.listTimeEntries.mockResolvedValue([entry(1, 5, 4)]);
    await load();
    expect(hours()).toEqual([[1, 4]]);
  });

  it('goes back to what Redmine has when a change is refused, and says why', async () => {
    api.updateLogEntry.mockRejectedValue(new Error('Hours is invalid'));
    await screen.setHours(get(screen.entries)[0], 2.5);
    expect(hours()).toEqual([[1, 2]]);
    expect(get(screen.saveError)).toBe('The time was not changed: Hours is invalid');
  });

  it('adds time to the entry that the task has on that day', async () => {
    await screen.addTime(5, DAY, 1);
    expect(api.updateLogEntry).toHaveBeenCalledWith(access, 1, expect.objectContaining({ hours: 3 }));
    expect(api.createLogEntry).not.toHaveBeenCalled();
  });

  it('makes one entry for a task that has none that day, however often it is clicked before it shows', async () => {
    const adding = screen.addTime(6, DAY, 0.5);
    void screen.addTime(6, DAY, 0.5);
    await adding;
    void screen.addTime(6, DAY, 0.5);
    expect(api.createLogEntry).toHaveBeenCalledExactlyOnceWith(access, { taskId: 6, spentOn: DAY, hours: 0.5, activityId: 8, comments: '' });

    api.listTimeEntries.mockResolvedValue([entry(1, 5, 2), entry(2, 6, 0.5)]);
    await load();
    expect(get(screen.adding)).toEqual({});
    await screen.addTime(6, DAY, 0.5);
    expect(api.updateLogEntry).toHaveBeenCalledWith(access, 2, expect.objectContaining({ hours: 1 }));
  });

  it('says which time was not logged', async () => {
    api.createLogEntry.mockRejectedValue(new Error('Comment cannot be blank'));
    await screen.addTime(6, DAY, 0.5);
    expect(get(screen.saveError)).toBe('0:30 on #6 was not logged: Comment cannot be blank');
    expect(get(screen.adding)).toEqual({});
  });

  it('hides an entry while it is removed, and shows it again when Redmine refuses', async () => {
    const removal = held();
    api.deleteLogEntry.mockReturnValueOnce(removal.promise);
    const removing = screen.remove(get(screen.entries)[0]);
    expect(hours()).toEqual([]);
    removal.reject(new Error('Not yours'));
    await removing;
    expect(hours()).toEqual([[1, 2]]);
    expect(get(screen.saveError)).toBe('The entry was not removed: Not yours');
  });

  it('does not take hours of one server for those of another with the same number', async () => {
    const first = held();
    api.updateLogEntry.mockReturnValueOnce(first.promise);
    const saving = screen.setHours(get(screen.entries)[0], 6);
    void screen.setHours(get(screen.entries)[0], 6.5);

    await screen.show({ ...server, id: 's2', apiToken: 'key2' }, '2026-12-21', '2026-12-27');
    expect(hours()).toEqual([[1, 2]]);
    await screen.setHours(get(screen.entries)[0], 1);
    first.resolve();
    await saving;

    expect(api.updateLogEntry.mock.calls.map(([to, , changes]) => [to.apiKey, changes.hours])).toEqual([['key', 6], ['key2', 1], ['key', 6.5]]);
    expect(hours()).toEqual([[1, 1]]);
  });

  it('does not keep the activities of a server that the user left while they were loading', async () => {
    let answer!: (list: typeof development[]) => void;
    api.listTimeActivities.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const adding = screen.addTime(6, DAY, 1);
    await screen.show({ ...server, id: 's2', apiToken: 'key2' }, '2026-12-21', '2026-12-27');
    answer([development]);
    await adding;
    expect(api.createLogEntry).toHaveBeenLastCalledWith(access, expect.objectContaining({ activityId: 8 }));

    api.listTimeActivities.mockResolvedValue([{ id: 30, name: 'Support' }]);
    await screen.addTime(6, DAY, 1);
    expect(api.createLogEntry).toHaveBeenLastCalledWith({ baseUrl: server.url, apiKey: 'key2' }, expect.objectContaining({ activityId: 30 }));
  });
});

describe('likelyActivity', () => {
  const activities = [development, testing];

  it('is the one last used for the task, else the last one used, else the first', () => {
    const entries = [entry(1, 5, 1, { activity: testing, spent_on: '2026-12-22' }), entry(2, 6, 1), entry(3, 5, 1, { spent_on: '2026-12-21' })];
    expect(likelyActivity(5, entries, activities)).toBe(testing.id);
    expect(likelyActivity(7, [entries[0]], activities)).toBe(testing.id);
    expect(likelyActivity(7, [], activities)).toBe(development.id);
    expect(likelyActivity(7, [], [])).toBeNull();
  });

  it('is never one that time can no longer be logged under', () => {
    expect(likelyActivity(5, [entry(1, 5, 1, { activity: { id: 99, name: 'Old' } })], activities)).toBe(development.id);
  });
});

describe('createTaskTitles', () => {
  beforeEach(() => void vi.resetAllMocks());

  it('asks once for each task that the screen does not know', async () => {
    api.listTasksById.mockResolvedValue([{ id: 7, subject: 'Closed long ago' } as never]);
    const { titles, load } = createTaskTitles();
    await load(server, [5, 7, 7], new Set([5]));
    await load(server, [5, 7], new Set([5]));
    expect(api.listTasksById).toHaveBeenCalledExactlyOnceWith(access, [7]);
    expect(get(titles)).toEqual({ 7: 'Closed long ago' });
  });

  it('asks again after a failure', async () => {
    api.listTasksById.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    const { load } = createTaskTitles();
    await load(server, [7], new Set());
    await load(server, [7], new Set());
    expect(api.listTasksById).toHaveBeenCalledTimes(2);
  });
});
