import { get, readable, writable } from 'svelte/store';
import { formatClock } from './calendar';
import { openTask } from './views';

// The time the user tracks on tasks with a timer. Every task can have a timer of its own, and one of them runs at a time:
// starting another one stops it. A stopped timer keeps its time until the user logs it (task-screen.ts puts it in the
// task's form, where it can be changed first), goes on with it, or discards it. Nothing is sent to Redmine from here.
//
// A timer that runs is kept as the moment it was started, so it goes on counting while the app is closed.

export interface TaskTimer {
  serverId: string;
  taskId: number;
  /** The title the task had when the timer was started, for where the task itself is not loaded. */
  subject: string;
  running: boolean;
  /** When it was last started, in milliseconds as Date.now() gives them */
  startedAt: number;
  /** What it had counted before that, or has counted in all when it is stopped, in milliseconds */
  counted: number;
}

/** Which task a timer is on. The same number is another task on another server. */
export type TimedTask = Pick<TaskTimer, 'serverId' | 'taskId'>;

const SAVED_TIMERS = 'gemiredmine.timers';
const MINUTE = 60_000;

const isSameTask = (a: TimedTask, b: TimedTask) => a.serverId === b.serverId && a.taskId === b.taskId;

function isTimer(value: unknown): value is TaskTimer {
  const { serverId, taskId, subject, running, startedAt, counted } = (value ?? {}) as Partial<TaskTimer>;
  return (
    typeof serverId === 'string' &&
    Number.isInteger(taskId) &&
    typeof subject === 'string' &&
    typeof running === 'boolean' &&
    Number.isFinite(startedAt) &&
    Number.isFinite(counted)
  );
}

/** The timers the last run left on this computer. None when they cannot be read. */
function savedTimers(): TaskTimer[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVED_TIMERS) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isTimer) : [];
  } catch {
    return [];
  }
}

/** Every timer with time that is not logged yet, the one started last first. The one that runs is always the first. */
export const timers = writable<TaskTimer[]>(savedTimers());

function change(update: (list: TaskTimer[]) => TaskTimer[]) {
  timers.update(update);
  try {
    localStorage.setItem(SAVED_TIMERS, JSON.stringify(get(timers)));
  } catch {
    // The timers still count while the app is open. They cannot be kept for the next start.
  }
}

/** The time now, once a second while something shows it. */
export const now = readable(Date.now(), (set) => {
  const update = () => set(Date.now());
  update();
  const interval = setInterval(update, 1000);
  return () => clearInterval(interval);
});

/** What a timer has counted at a moment, in milliseconds. Never less than before, also when the clock was set back. */
export const countedAt = (timer: TaskTimer, moment: number): number =>
  timer.counted + (timer.running ? Math.max(0, moment - timer.startedAt) : 0);

/** Time as a timer shows it, such as 1:05:09. */
export function formatTimer(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${Math.floor(seconds / 3600)}:${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`;
}

/** The hours to log for a stopped timer, as they are typed in a form: to the minute, and one minute at least. */
export const hoursToLog = (timer: TaskTimer): string => formatClock(Math.max(MINUTE, timer.counted) / (60 * MINUTE));

export const timerOf = (list: readonly TaskTimer[], task: TimedTask): TaskTimer | null =>
  list.find((timer) => isSameTask(timer, task)) ?? null;

const stopped = (timer: TaskTimer, moment: number): TaskTimer =>
  timer.running ? { ...timer, running: false, counted: countedAt(timer, moment) } : timer;

/** Starts the timer of a task, or goes on with it. The timer that runs on another task stops, and keeps its time. */
export function startTimer({ serverId, taskId, subject }: TimedTask & Pick<TaskTimer, 'subject'>) {
  const moment = Date.now();
  change((list) => {
    const known = timerOf(list, { serverId, taskId });
    if (known?.running) return list;
    const others = list.filter((timer) => timer !== known).map((timer) => stopped(timer, moment));
    return [{ serverId, taskId, subject, running: true, startedAt: moment, counted: known?.counted ?? 0 }, ...others];
  });
}

/** The task whose tracked time the user wants to look at and log, until its form has been shown. */
export const reviewing = writable<TimedTask | null>(null);

/** Stops the timer of a task, and opens the task to log what it counted. */
export function reviewTimer({ serverId, taskId }: TimedTask) {
  const moment = Date.now();
  change((list) => list.map((timer) => (isSameTask(timer, { serverId, taskId }) ? stopped(timer, moment) : timer)));
  reviewing.set({ serverId, taskId });
  openTask(serverId, taskId);
}

/** Lets go of a timer and its time, without logging it. */
export function discardTimer(task: TimedTask) {
  change((list) => list.filter((timer) => !isSameTask(timer, task)));
}

/**
 * Takes the time that was logged off its timer. That is all of it, so the timer goes, unless it was started again while
 * the time was on its way to Redmine: it then keeps what it counted since.
 */
export function settleTimer(logged: TaskTimer) {
  change((list) =>
    list.flatMap((timer) => {
      if (!isSameTask(timer, logged)) return [timer];
      const counted = Math.max(0, timer.counted - logged.counted);
      return timer.running || counted > 0 ? [{ ...timer, counted }] : [];
    })
  );
}
