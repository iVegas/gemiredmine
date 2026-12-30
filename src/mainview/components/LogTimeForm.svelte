<script lang="ts">
  import { tick } from 'svelte';
  import type { RedmineReference } from '../../core/redmine/types';
  import type { ServerConnection } from '../lib/store';
  import { reveal } from '../lib/reveal';
  import type { LogTimeFormState } from '../lib/task-screen';
  import DayTimeTotals from './DayTimeTotals.svelte';
  import HoursField from './HoursField.svelte';
  import TimerNote from './TimerNote.svelte';

  // The form that logs time on a task. What it does is in lib/task-screen.ts.

  export let server: ServerConnection;
  export let taskId: number;
  /** The project of the task */
  export let project: RedmineReference;
  export let form: LogTimeFormState;

  const { activities, activitiesError, draft, saving, saveError, saved, fromTimer, attention, close, submit } = form;

  let element: HTMLFormElement;
  $: if ($attention > 0) void show();

  /** The form can be below what fits on the screen when the user stops the timer. */
  async function show() {
    await tick();
    if (element) reveal(element);
  }
</script>

<form
  bind:this={element}
  aria-label="Log time on #{taskId}"
  class="mb-4 space-y-3 rounded-md border border-gray-200 bg-gray-50 p-3"
  on:submit|preventDefault={submit}
>
  {#if $fromTimer}<TimerNote timer={$fromTimer} />{/if}
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
    <HoursField id="log-hours-{taskId}" bind:value={$draft.hours} />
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
  <!-- The time is logged to the task's project, so that is the one the figures name. -->
  <DayTimeTotals {server} day={$draft.spentOn} {project} />
  <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
    Comment
    <input type="text" bind:value={$draft.comments} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
  </label>

  {#if $activitiesError}<p role="alert" class="text-sm text-red-700">The activities cannot be loaded: {$activitiesError}</p>{/if}
  {#if $saveError}<p role="alert" class="text-sm text-red-700">{$saveError}</p>{/if}

  <div class="flex flex-wrap items-center justify-between gap-2">
    <p role="status" class="text-sm text-green-700">{$saved}</p>
    <div class="flex gap-2">
      <button type="button" class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={close}>
        Close
      </button>
      <button
        type="submit"
        disabled={$saving || $activities.length === 0}
        class="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
      >
        {$saving ? 'Logging…' : 'Log time'}
      </button>
    </div>
  </div>
</form>
