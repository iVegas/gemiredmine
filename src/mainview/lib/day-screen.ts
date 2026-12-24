import { derived, get, writable } from 'svelte/store';
import type { RedmineTimeEntry } from '../../core/redmine/types';
import type { ServerAccess, TimeActivity } from '../../shared/backend';
import { redmineApi } from './api';
import { formatClock } from './calendar';
import { accessTo, describeError } from './loader';
import { createRangeLog } from './screen-data';
import type { ServerConnection } from './store';

// The time the user logged in some days, and changing it with one click: more or less time on an entry, more time on a
// task, removing an entry. The screen shows a change at once and catches up with Redmine behind it. The component calls
// `show`, also after `redmineChanges`, which every write here raises.

/** The 4 decimals that hours are kept with (parseHours), so that sums do not pick up floating point noise. */
const roundHours = (hours: number) => Math.round(hours * 10000) / 10000;

/** The activity to log a task's time under: the one last used for the task, else the one last used at all, else the first. */
export function likelyActivity(taskId: number, entries: RedmineTimeEntry[], activities: TimeActivity[]): number | null {
  const latest = (list: RedmineTimeEntry[]) =>
    [...list].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id).find((entry) => activities.some(({ id }) => id === entry.activity.id));
  const entry = latest(entries.filter((candidate) => candidate.issue?.id === taskId)) ?? latest(entries);
  return entry?.activity.id ?? activities[0]?.id ?? null;
}

const without = <T>(map: Record<number, T>, id: number): Record<number, T> => {
  const { [id]: _gone, ...rest } = map;
  return rest;
};

export function createDayScreen() {
  const log = createRangeLog();
  let server: ServerConnection | null = null;
  let activities: TimeActivity[] = [];

  /** Hours the user set that Redmine does not have yet, or that have not been loaded back, by entry id. */
  const hoursSet = writable<Record<number, number>>({});
  /** Entries being removed, by entry id. */
  const removing = writable<Record<number, true>>({});
  /** Tasks whose first entry of the day is being made, by task id. */
  const adding = writable<Record<number, true>>({});
  const saveError = writable('');
  /** The hours to send for each entry that is being changed, by server and entry id. */
  const wanted = new Map<string, number>();
  // What is done stays marked until the entries have been loaded again, so the screen never shows the old state in between.
  let done: Array<() => unknown> = [];

  log.data.subscribe(() => {
    const settled = done;
    done = [];
    for (const clear of settled) clear();
  });

  const entries = derived([log.data, hoursSet, removing], ([$entries, $hours, $removing]) =>
    $entries.filter((entry) => !$removing[entry.id]).map((entry) => (entry.id in $hours ? { ...entry, hours: $hours[entry.id] } : entry))
  );

  function show(next: ServerConnection, from: string, to: string) {
    if (server && server.id !== next.id) {
      hoursSet.set({});
      removing.set({});
      adding.set({});
      saveError.set('');
      activities = [];
      done = [];
    }
    server = next;
    return log.load(next, from, to);
  }

  /** Whether the screen still shows the server that a write was started on. The ids of another one mean other entries. */
  const isShowing = (owner: ServerConnection) => server?.id === owner.id;

  /** Sets the hours of an entry. Clicks that come while one is being sent are sent together, as the last value. */
  async function setHours(entry: RedmineTimeEntry, hours: number) {
    const owner = server;
    const access = owner && accessTo(owner);
    if (!access || !(hours > 0)) return;
    const { id } = entry;
    const key = `${owner.id}:${id}`;
    const isSending = wanted.has(key);
    wanted.set(key, roundHours(hours));
    hoursSet.update((map) => ({ ...map, [id]: roundHours(hours) }));
    if (isSending) return;

    const forget = () => {
      if (isShowing(owner) && !wanted.has(key)) hoursSet.update((map) => without(map, id));
    };
    saveError.set('');
    try {
      let sent: number | undefined;
      while (wanted.get(key) !== sent) {
        const next = wanted.get(key)!;
        await redmineApi.updateLogEntry(access, id, {
          spentOn: entry.spent_on,
          hours: next,
          activityId: entry.activity.id,
          comments: entry.comments ?? '',
        });
        sent = next;
      }
      wanted.delete(key);
      done.push(forget);
    } catch (err) {
      wanted.delete(key);
      forget();
      saveError.set(`The time was not changed: ${describeError(err)}`);
    }
  }

  async function activityFor(owner: ServerConnection, access: ServerAccess, taskId: number): Promise<number> {
    const logged = get(log.data);
    const known = activities.length > 0 ? activities : await redmineApi.listTimeActivities(access);
    if (isShowing(owner)) activities = known;
    const id = likelyActivity(taskId, logged, known);
    if (id === null) throw new Error('This server has no activity to log time under.');
    return id;
  }

  /** Adds time to a task on a day: to the entry the task already has that day, or as a new one. */
  async function addTime(taskId: number, day: string, hours: number) {
    const owner = server;
    const access = owner && accessTo(owner);
    if (!access || get(adding)[taskId]) return;
    const existing = get(entries).filter((entry) => entry.issue?.id === taskId && entry.spent_on === day).at(-1);
    if (existing) return setHours(existing, existing.hours + hours);

    adding.update((map) => ({ ...map, [taskId]: true }));
    saveError.set('');
    try {
      const activityId = await activityFor(owner, access, taskId);
      await redmineApi.createLogEntry(access, { taskId, spentOn: day, hours, activityId, comments: '' });
      done.push(() => isShowing(owner) && adding.update((map) => without(map, taskId)));
    } catch (err) {
      if (isShowing(owner)) adding.update((map) => without(map, taskId));
      saveError.set(`${formatClock(hours)} on #${taskId} was not logged: ${describeError(err)}`);
    }
  }

  /** Removes an entry for good. The screen asks the user first. */
  async function remove(entry: RedmineTimeEntry) {
    const owner = server;
    const access = owner && accessTo(owner);
    if (!access || get(removing)[entry.id]) return;
    removing.update((map) => ({ ...map, [entry.id]: true }));
    saveError.set('');
    try {
      await redmineApi.deleteLogEntry(access, entry.id);
      done.push(() => isShowing(owner) && removing.update((map) => without(map, entry.id)));
    } catch (err) {
      if (isShowing(owner)) removing.update((map) => without(map, entry.id));
      saveError.set(`The entry was not removed: ${describeError(err)}`);
    }
  }

  return { entries, loading: log.loading, error: log.error, adding, saveError, show, setHours, addTime, remove };
}

/**
 * What tasks are called, by number, for entries that only have the number. `known` are the tasks the screen already has.
 * A title that cannot be found is left out, and the screen shows the number.
 */
export function createTaskTitles() {
  const titles = writable<Record<number, string>>({});
  const asked = new Set<number>();
  let serverId = '';

  async function load(server: ServerConnection, taskIds: number[], known: ReadonlySet<number>) {
    if (server.id !== serverId) {
      serverId = server.id;
      asked.clear();
      titles.set({});
    }
    const access = accessTo(server);
    const missing = [...new Set(taskIds)].filter((id) => !known.has(id) && !asked.has(id));
    if (!access || missing.length === 0) return;
    missing.forEach((id) => asked.add(id));
    try {
      const tasks = await redmineApi.listTasksById(access, missing);
      if (server.id !== serverId) return;
      titles.update((map) => ({ ...map, ...Object.fromEntries(tasks.map((task) => [task.id, task.subject])) }));
    } catch {
      // The number says enough to go on with. The titles are asked for again with the next entries.
      if (server.id === serverId) missing.forEach((id) => asked.delete(id));
    }
  }

  return { titles, load };
}
