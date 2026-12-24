import { writable } from 'svelte/store';

/**
 * Counts the writes this window has made to Redmine: time entries and tasks, whether the user saved them or an approved
 * agent change did. A view reads Redmine when it mounts, and open tabs stay mounted, so without this count a change made
 * elsewhere in the window (such as an approval in the notice) would not show until the view was opened again.
 */
export const redmineChanges = writable(0);

/** Records one successful write. Called by the API wrapper, so every write counts. */
export function noteRedmineChange(): void {
  redmineChanges.update((count) => count + 1);
}

/** Counts the writes that changed a task, for what shows tasks and not the time logged on them. */
export const taskChanges = writable(0);

/** Records one successful change of a task. It is a change of Redmine data as well. */
export function noteTaskChange(): void {
  taskChanges.update((count) => count + 1);
  noteRedmineChange();
}
