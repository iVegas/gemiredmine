import { derived, get, writable } from 'svelte/store';
import type { RedmineIssue, RedmineReference } from '../../core/redmine/types';
import type { ServerAccess, TaskStatus } from '../../shared/backend';
import { redmineApi } from './api';
import { accessTo, createLoader, describeError } from './loader';
import { createMyTasks } from './screen-data';
import type { ServerConnection } from './store';
import { compareDueDates } from './todo';

export interface BoardColumn {
  status: TaskStatus;
  /** The ones due soonest first */
  tasks: RedmineIssue[];
}

/** A move that Redmine has taken, for the message about it and the way back. */
export interface Move {
  task: RedmineIssue;
  from: TaskStatus;
  to: TaskStatus;
}

/**
 * The tasks by status, a column for each status in the order of the server. A status that the server did not list, or all
 * of them when the list could not be loaded, comes after those, so that no task is missing.
 */
export function boardColumns(statuses: readonly TaskStatus[], tasks: readonly RedmineIssue[]): BoardColumn[] {
  const columns = new Map<number, BoardColumn>(statuses.map((status) => [status.id, { status, tasks: [] }]));
  for (const task of tasks) {
    if (!columns.has(task.status.id)) columns.set(task.status.id, { status: asStatus(task.status, statuses), tasks: [] });
    columns.get(task.status.id)!.tasks.push(task);
  }
  // The sort is stable, so tasks due on the same day stay in the order the server gave them: highest priority first.
  for (const column of columns.values()) column.tasks.sort(compareDueDates);
  return [...columns.values()];
}

/** The user's open tasks have open statuses, so one that is not on the list is open too. */
const asStatus = ({ id, name }: RedmineReference, statuses: readonly TaskStatus[]): TaskStatus =>
  statuses.find((status) => status.id === id) ?? { id, name, closed: false };

/** The open tasks assigned to the user, by status, and moving them from one status to another. */
export function createBoardScreen() {
  const tasks = createMyTasks();
  const statuses = createLoader(async (access: ServerAccess) => (await redmineApi.listTaskOptions(access)).statuses, [] as TaskStatus[]);
  let server: ServerConnection | null = null;

  /** Where the user put a task, by task id, until the tasks have been loaded again. */
  const placed = writable<Record<number, TaskStatus>>({});
  const saveError = writable('');
  const moved = writable<Move | null>(null);
  /** The tasks whose new status is being sent, by server and task id. */
  const sending = new Set<string>();
  // As in lib/day-screen.ts: a task stays where it was put until the list is new, so it never jumps back in between.
  let done: Array<() => void> = [];

  tasks.data.subscribe(() => {
    const settled = done;
    done = [];
    for (const clear of settled) clear();
  });

  const columns = derived([statuses.data, tasks.data, placed], ([$statuses, $tasks, $placed]) =>
    boardColumns(
      $statuses,
      $tasks.map((task) => (task.id in $placed ? { ...task, status: $placed[task.id] } : task))
    )
  );

  async function show(next: ServerConnection, projectId?: number) {
    const isOther = server?.id !== next.id;
    if (isOther) {
      statuses.reset();
      placed.set({});
      saveError.set('');
      moved.set(null);
      done = [];
    }
    server = next;
    const access = accessTo(next);
    if (!access) return;
    // Statuses rarely change, so they are loaded once, and again after a failure.
    const needsStatuses = get(statuses.data).length === 0 && !get(statuses.loading);
    await Promise.all([tasks.load(next, projectId), needsStatuses ? statuses.load(access) : undefined]);
  }

  /** Gives a task another status. It is shown there at once, and goes back when Redmine does not take it. */
  async function move(task: RedmineIssue, to: TaskStatus) {
    const owner = server;
    const access = owner && accessTo(owner);
    const key = `${owner?.id}:${task.id}`;
    if (!access || task.status.id === to.id || sending.has(key)) return;
    const from = asStatus(task.status, get(statuses.data));
    const isShowing = () => server?.id === owner.id;
    // A copy, to tell this move from a later one of the same task, such as Undo before the list was loaded again.
    const place = { ...to };
    const forget = () => {
      if (isShowing() && get(placed)[task.id] === place) placed.update(({ [task.id]: _gone, ...others }) => others);
    };
    const say = (message: string) => {
      if (isShowing()) saveError.set(message);
    };

    placed.update((all) => ({ ...all, [task.id]: place }));
    saveError.set('');
    moved.set(null);
    sending.add(key);
    try {
      await redmineApi.updateTask(access, task.id, { statusId: to.id });
    } catch (err) {
      forget();
      say(`“${task.subject}” was not moved: ${describeError(err)}`);
      return;
    } finally {
      sending.delete(key);
    }
    done.push(forget);

    // Redmine accepts a change that the user's role does not allow, and leaves the status as it was. A closed task is not
    // on the list of open ones, so the task itself is asked.
    try {
      const [now] = await redmineApi.listTasksById(access, [task.id]);
      if (now?.status.id === to.id) {
        if (isShowing()) moved.set({ task, from, to });
      } else if (now) {
        say(`Redmine kept “${task.subject}” in ${now.status.name}. Your role may not allow this change.`);
      }
    } catch (err) {
      say(`“${task.subject}” was sent to ${to.name}, but Redmine could not be asked whether it is there: ${describeError(err)}`);
    }
  }

  /** Takes the last move back. */
  async function undo() {
    const last = get(moved);
    if (last) await move({ ...last.task, status: last.to }, last.from);
  }

  return {
    columns,
    statuses: statuses.data,
    statusesError: statuses.error,
    loading: tasks.loading,
    error: tasks.error,
    /** The tasks on their way to another status, by task id */
    placed,
    saveError,
    moved,
    show,
    move,
    undo,
  };
}
