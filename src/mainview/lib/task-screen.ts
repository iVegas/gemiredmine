import { get, writable } from 'svelte/store';
import type { RedmineTimeEntry } from '../../core/redmine/types';
import type { TaskDetails, TaskOptions, TimeActivity } from '../../shared/backend';
import { redmineApi } from './api';
import { startChatPanel } from './assistant-dock';
import { formatHours, parseHours, toDateKey } from './calendar';
import { accessTo, describeError } from './loader';
import type { ServerConnection } from './store';
import { hoursToLog, settleTimer, type TaskTimer } from './timers';
import { formatDueDate } from './todo';
import { setViewLabel, taskView } from './views';

// One open task: what it shows, the form that logs time on it and the form that changes it. This is the behaviour every
// theme shares; a theme only decides how it looks. Each component that shows a task creates one and calls `show`.

export type TaskScreen = ReturnType<typeof createTaskScreen>;
export type LogTimeFormState = TaskScreen['logForm'];
export type EditTaskFormState = TaskScreen['editForm'];

export function createTaskScreen() {
  let server: ServerConnection;
  let taskId: number;

  const details = writable<TaskDetails | null>(null);
  const loading = writable(false);
  const error = writable('');
  const logEntries = writable<RedmineTimeEntry[]>([]);
  const logsError = writable('');
  // Responses for a task or a server the screen has moved on from are ignored.
  let latestRequest = 0;

  async function reload() {
    const access = accessTo(server);
    if (!access) return;

    const request = ++latestRequest;
    const { id: serverId } = server;
    const id = taskId;
    loading.set(true);
    error.set('');
    logsError.set('');
    // The time logged is fetched on its own: a user may see a task and not the time that others logged on it.
    const logs = redmineApi.listTaskLogEntries(access, id).then(
      (entries) => ({ entries }),
      (err: unknown) => ({ failure: describeError(err) })
    );
    try {
      const task = await redmineApi.getTask(access, id);
      if (request !== latestRequest) return;
      details.set(task);
      setViewLabel(taskView(serverId, id), `#${id} ${task.issue.subject}`);
    } catch (err) {
      if (request !== latestRequest) return;
      details.set(null);
      error.set(describeError(err));
    } finally {
      if (request === latestRequest) loading.set(false);
    }

    const result = await logs;
    if (request !== latestRequest) return;
    if ('entries' in result) {
      logEntries.set(result.entries);
    } else {
      logEntries.set([]);
      logsError.set(result.failure);
    }
  }

  /** Shows a task of a server, and loads it. */
  function show(nextServer: ServerConnection, nextTaskId: number) {
    server = nextServer;
    taskId = nextTaskId;
    return reload();
  }

  /**
   * Opens a chat about this task, in a window beside it. The question is started for the user, who finishes it: the
   * number is in the text, so the assistant reads the task with the same tool an agent would.
   */
  function askAssistant() {
    const subject = get(details)?.issue.subject ?? '';
    startChatPanel({
      title: `Task #${taskId}`,
      draft: `About task #${taskId}${subject ? ` (${subject})` : ''}: `,
    });
  }

  function createLogForm() {
    const open = writable(false);
    const activities = writable<TimeActivity[]>([]);
    const activitiesError = writable('');
    // The hours are text, so that "1,01" and "1:01" can be typed as well as "1.01"; they are read by parseHours.
    const draft = writable({ hours: '', spentOn: toDateKey(new Date()), activityId: null as number | null, comments: '' });
    const saving = writable(false);
    const saveError = writable('');
    const saved = writable('');
    /** The stopped timer whose time the form was filled with, or null. */
    const fromTimer = writable<TaskTimer | null>(null);
    /** Goes up when the user stopped the timer or asked to log its time, so that the form is brought into sight. */
    const attention = writable(0);
    let wasRunning = false;

    /** Opens the form. The activities are fetched the first time. */
    async function start() {
      open.set(true);
      saved.set('');
      const access = accessTo(server);
      if (get(activities).length > 0 || !access) return;
      activitiesError.set('');
      try {
        const list = await redmineApi.listTimeActivities(access);
        activities.set(list);
        draft.update((current) => ({ ...current, activityId: current.activityId ?? list[0]?.id ?? null }));
      } catch (err) {
        activitiesError.set(describeError(err));
      }
    }

    /**
     * Takes over the time of the task's timer while it is stopped: the form opens with it, for the user to look at and to
     * log. When the timer runs again or is gone, its hours leave the form, unless the user changed them. The component
     * calls this whenever the timer changes.
     */
    function followTimer(timer: TaskTimer | null) {
      const before = get(fromTimer);
      const stopped = timer && !timer.running ? timer : null;
      if (stopped && stopped.counted !== before?.counted) {
        // Work that went on past midnight belongs to the day it was started.
        draft.update((current) => ({ ...current, hours: hoursToLog(stopped), spentOn: toDateKey(new Date(stopped.startedAt)) }));
        fromTimer.set(stopped);
        if (!get(open)) void start();
        if (wasRunning) attention.update((count) => count + 1);
      } else if (!stopped && before) {
        fromTimer.set(null);
        draft.update((current) => (current.hours === hoursToLog(before) ? { ...current, hours: '', spentOn: toDateKey(new Date()) } : current));
      }
      wasRunning = timer?.running ?? false;
    }

    /** Opens the form where the user can see it, to log the time of the timer. */
    function review() {
      if (!get(open)) void start();
      attention.update((count) => count + 1);
    }

    async function submit() {
      const access = accessTo(server);
      if (!access || get(saving)) return;
      const tracked = get(fromTimer);
      const { hours: typed, spentOn, activityId, comments } = get(draft);
      const hours = parseHours(typed);
      if (hours === null) {
        saveError.set(typed.trim() === '' ? 'Enter the hours, the date and an activity.' : 'Enter the time as hours, like 1.5, 1,5 or 1:30.');
        return;
      }
      if (!spentOn || activityId === null) {
        saveError.set('Enter the hours, the date and an activity.');
        return;
      }

      saving.set(true);
      saveError.set('');
      saved.set('');
      try {
        await redmineApi.createLogEntry(access, { taskId, spentOn, hours, activityId, comments: comments.trim() });
        saved.set(`Logged ${formatHours(hours)} on ${formatDueDate(spentOn)}.`);
        draft.update((current) => ({ ...current, hours: '', comments: '', ...(tracked ? { spentOn: toDateKey(new Date()) } : {}) }));
        if (tracked) settleTimer(tracked);
        // The entries and the spent time of the task are fetched again, so the new entry is in the list at once.
        await reload();
      } catch (err) {
        saveError.set(`The time could not be logged: ${describeError(err)}`);
      } finally {
        saving.set(false);
      }
    }

    return {
      open,
      activities,
      activitiesError,
      draft,
      saving,
      saveError,
      saved,
      fromTimer,
      attention,
      start,
      followTimer,
      review,
      close: () => open.set(false),
      submit,
    };
  }

  // Redmine decides which fields this user may change, and a refused change says so.
  function createEditForm() {
    const open = writable(false);
    const options = writable<TaskOptions | null>(null);
    const optionsError = writable('');
    const draft = writable({
      subject: '',
      description: '',
      statusId: null as number | null,
      priorityId: null as number | null,
      startDate: '',
      dueDate: '',
      doneRatio: 0,
      estimatedHours: '',
      notes: '',
    });
    const saving = writable(false);
    const saveError = writable('');
    const saved = writable('');

    /** Fetches the statuses and priorities a task can take, the first time. */
    async function loadOptions() {
      const access = accessTo(server);
      if (get(options) || !access) return;
      optionsError.set('');
      try {
        options.set(await redmineApi.listTaskOptions(access));
      } catch (err) {
        optionsError.set(describeError(err));
      }
    }

    /** Opens the form with the task's current values. */
    async function start() {
      const current = get(details)?.issue;
      const access = accessTo(server);
      if (!current || !access) return;
      draft.set({
        subject: current.subject,
        description: current.description ?? '',
        statusId: current.status.id,
        priorityId: current.priority.id,
        startDate: current.start_date ?? '',
        dueDate: current.due_date ?? '',
        doneRatio: current.done_ratio ?? 0,
        estimatedHours: current.estimated_hours ? String(current.estimated_hours) : '',
        notes: '',
      });
      open.set(true);
      saved.set('');
      saveError.set('');
      await loadOptions();
    }

    /** Gives the task another status or priority at once, without the form. Its other fields stay as they are. */
    async function change(field: 'status' | 'priority', id: number) {
      const access = accessTo(server);
      if (!access || get(saving) || get(details)?.issue[field].id === id) return;
      saving.set(true);
      saveError.set('');
      saved.set('');
      try {
        await redmineApi.updateTask(access, taskId, field === 'status' ? { statusId: id } : { priorityId: id });
        await reload();
        // Redmine accepts a change that the user's role does not allow, and leaves the field as it was.
        const now = get(details)?.issue[field];
        if (now?.id === id) saved.set(`The ${field} is now ${now.name}.`);
        else if (now) saveError.set(`Redmine kept the ${field} ${now.name}. Your role may not allow this change.`);
      } catch (err) {
        saveError.set(`The change was not saved: ${describeError(err)}`);
      } finally {
        saving.set(false);
      }
    }

    async function submit() {
      const access = accessTo(server);
      if (!access || get(saving)) return;
      const { description, statusId, priorityId, startDate, dueDate, doneRatio, estimatedHours, ...text } = get(draft);
      const subject = text.subject.trim();
      const estimate = estimatedHours.trim() === '' ? null : parseHours(estimatedHours);
      if (subject === '') {
        saveError.set('Enter a subject.');
        return;
      }
      if (statusId === null || priorityId === null) {
        saveError.set('Choose a status and a priority.');
        return;
      }
      if (!(doneRatio >= 0 && doneRatio <= 100)) {
        saveError.set('% Done must be between 0 and 100.');
        return;
      }
      if (estimate === null && estimatedHours.trim() !== '') {
        saveError.set('Enter the estimate as hours, like 8 or 2:30.');
        return;
      }

      saving.set(true);
      saveError.set('');
      saved.set('');
      try {
        await redmineApi.updateTask(access, taskId, {
          subject,
          description,
          statusId,
          priorityId,
          startDate: startDate || null,
          dueDate: dueDate || null,
          doneRatio,
          estimatedHours: estimate,
          notes: text.notes.trim(),
        });
        open.set(false);
        saved.set('Saved.');
        await reload();
      } catch (err) {
        saveError.set(`The change was not saved: ${describeError(err)}`);
      } finally {
        saving.set(false);
      }
    }

    return { open, options, optionsError, draft, saving, saveError, saved, loadOptions, start, change, close: () => open.set(false), submit };
  }

  return {
    details,
    loading,
    error,
    logEntries,
    logsError,
    show,
    reload,
    askAssistant,
    logForm: createLogForm(),
    editForm: createEditForm(),
  };
}
