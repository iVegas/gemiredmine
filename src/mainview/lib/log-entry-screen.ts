import { get, writable } from 'svelte/store';
import type { RedmineTimeEntry } from '../../core/redmine/types';
import type { ServerAccess, TimeActivity } from '../../shared/backend';
import { redmineApi } from './api';
import { formatHours, parseHours } from './calendar';
import { accessTo, createLoader, describeError } from './loader';
import type { ServerConnection } from './store';
import { logView, setViewLabel } from './views';

// One open log entry and the form that changes it. Shared by every theme, like task-screen.ts.

export type LogEntryScreen = ReturnType<typeof createLogEntryScreen>;
export type EditLogEntryFormState = LogEntryScreen['editForm'];

export function createLogEntryScreen() {
  let server: ServerConnection;
  let entryId: number;

  const { data: entry, loading, error, load } = createLoader<RedmineTimeEntry | null, [ServerAccess, number]>(
    (access, id) => redmineApi.getLogEntry(access, id),
    null
  );

  async function reload() {
    const access = accessTo(server);
    if (!access) return;
    const { id: serverId } = server;
    const id = entryId;
    await load(access, id);
    const loaded = get(entry);
    if (loaded?.id === id) setViewLabel(logView(serverId, id), `Log #${id} · ${formatHours(loaded.hours)}`);
  }

  /** Shows a log entry of a server, and loads it. */
  function show(nextServer: ServerConnection, nextEntryId: number) {
    server = nextServer;
    entryId = nextEntryId;
    return reload();
  }

  // Redmine decides who may change an entry: a refused change says so in the form.
  function createEditForm() {
    const open = writable(false);
    const activities = writable<TimeActivity[]>([]);
    const activitiesError = writable('');
    const draft = writable({ hours: '', spentOn: '', activityId: null as number | null, comments: '' });
    const saving = writable(false);
    const saveError = writable('');
    const saved = writable('');

    /** Opens the form with the entry's current values. The activities are fetched the first time. */
    async function start() {
      const current = get(entry);
      if (!current) return;
      draft.set({
        hours: String(current.hours),
        spentOn: current.spent_on,
        activityId: current.activity.id,
        comments: current.comments ?? '',
      });
      open.set(true);
      saved.set('');
      saveError.set('');
      const access = accessTo(server);
      if (get(activities).length > 0 || !access) return;
      activitiesError.set('');
      try {
        activities.set(await redmineApi.listTimeActivities(access));
      } catch (err) {
        activitiesError.set(describeError(err));
      }
    }

    async function submit() {
      const { hours: typed, spentOn, activityId, comments } = get(draft);
      const hours = parseHours(typed);
      if (hours === null) {
        saveError.set('Enter the time as hours, like 1.5, 1,5 or 1:30.');
        return;
      }
      if (!spentOn || activityId === null) {
        saveError.set('Enter the date and an activity.');
        return;
      }
      const access = accessTo(server);
      if (!access || get(saving)) return;

      saving.set(true);
      saveError.set('');
      saved.set('');
      try {
        await redmineApi.updateLogEntry(access, entryId, { spentOn, hours, activityId, comments: comments.trim() });
        open.set(false);
        saved.set('Saved.');
        await reload();
      } catch (err) {
        saveError.set(`The change was not saved: ${describeError(err)}`);
      } finally {
        saving.set(false);
      }
    }

    return { open, activities, activitiesError, draft, saving, saveError, saved, start, close: () => open.set(false), submit };
  }

  return { entry, loading, error, show, reload, editForm: createEditForm() };
}
