<script lang="ts">
  import type { RedmineReference } from '../../core/redmine/types';
  import type { EditLogEntryFormState } from '../lib/log-entry-screen';
  import type { ServerConnection } from '../lib/store';
  import DayTimeTotals from './DayTimeTotals.svelte';
  import HoursField from './HoursField.svelte';

  // The form that changes a log entry. What it does is in lib/log-entry-screen.ts.

  export let server: ServerConnection;
  export let entryId: number;
  /** The project of the entry */
  export let project: RedmineReference;
  export let form: EditLogEntryFormState;

  const { activities, activitiesError, draft, saving, saveError, close, submit } = form;
</script>

<form
  aria-label="Edit log entry #{entryId}"
  class="space-y-3 rounded-lg border border-gray-200 bg-white p-4 shadow"
  on:submit|preventDefault={submit}
>
  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
    <HoursField id="edit-hours-{entryId}" bind:value={$draft.hours} />
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      Date
      <input type="date" required bind:value={$draft.spentOn} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
    </label>
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      Activity
      <select required disabled={$activities.length === 0} bind:value={$draft.activityId} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60">
        {#each $activities as activity (activity.id)}
          <option value={activity.id}>{activity.name}</option>
        {/each}
      </select>
    </label>
  </div>
  <!-- The entry keeps its project, so that is the one the figures name; the entry itself is not counted. -->
  <DayTimeTotals {server} day={$draft.spentOn} {project} excludeEntryId={entryId} />
  <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
    Comment
    <textarea rows="3" bind:value={$draft.comments} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"></textarea>
  </label>

  {#if $activitiesError}<p role="alert" class="text-sm text-red-700">The activities cannot be loaded: {$activitiesError}</p>{/if}
  {#if $saveError}<p role="alert" class="text-sm text-red-700">{$saveError}</p>{/if}

  <div class="flex flex-wrap justify-end gap-2">
    <button type="button" class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={close}>
      Cancel
    </button>
    <button
      type="submit"
      disabled={$saving || $activities.length === 0}
      class="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
    >
      {$saving ? 'Saving…' : 'Save'}
    </button>
  </div>
</form>
