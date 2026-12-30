<script lang="ts">
  import { tick } from 'svelte';
  import { formatClock, parseHours } from '../lib/calendar';
  import { reveal } from '../lib/reveal';
  import type { LogTimeFormState } from '../lib/task-screen';
  import TimerNote from './TimerNote.svelte';

  // Logging time, open at the top of every task because it is what most visits are for. What it does is in
  // lib/task-screen.ts, as in every theme.

  export let taskId: number;
  export let form: LogTimeFormState;
  /** What was spent and estimated so far */
  export let spent: string;

  const { activities, activitiesError, draft, saving, saveError, saved, fromTimer, attention, submit } = form;
  const AMOUNTS = [0.5, 1, 2, 4];
  const field = 'min-h-10 rounded-lg border border-gray-400 bg-white px-3 text-[15px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500';

  $: hours = parseHours($draft.hours);

  let element: HTMLFormElement;
  $: if ($attention > 0) void show();

  /** The form can be below what fits on the screen when the user stops the timer. */
  async function show() {
    await tick();
    if (element) reveal(element);
  }
</script>

<form bind:this={element} aria-label="Log time on #{taskId}" class="flex flex-col gap-3 rounded-xl bg-gray-100 p-4 text-[15px]" on:submit|preventDefault={submit}>
  <div class="flex flex-wrap justify-between gap-x-4">
    <h3 class="font-semibold">Log time</h3>
    <span class="text-gray-600">{spent}</span>
  </div>

  {#if $fromTimer}<TimerNote timer={$fromTimer} />{/if}

  <div class="flex flex-wrap items-end gap-x-3 gap-y-3">
    <div role="group" aria-label="Common amounts" class="flex gap-1.5">
      {#each AMOUNTS as amount (amount)}
        <button
          type="button"
          aria-pressed={hours === amount}
          class="min-h-10 min-w-12 rounded-lg border px-2 font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 {hours === amount ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-400 bg-white hover:bg-gray-50'}"
          on:click={() => ($draft.hours = formatClock(amount))}
        >
          {formatClock(amount)}
        </button>
      {/each}
    </div>
    <label class="flex flex-col gap-1 text-[13px] text-gray-600">
      Hours
      <input type="text" inputmode="decimal" autocomplete="off" placeholder="1:30" bind:value={$draft.hours} class="{field} w-20 placeholder:text-gray-500" />
    </label>
    <label class="flex flex-col gap-1 text-[13px] text-gray-600">
      Activity
      <select required disabled={$activities.length === 0} bind:value={$draft.activityId} class="{field} max-w-44 disabled:opacity-60">
        {#each $activities as activity (activity.id)}
          <option value={activity.id}>{activity.name}</option>
        {/each}
      </select>
    </label>
    <label class="flex flex-col gap-1 text-[13px] text-gray-600">
      Date
      <input type="date" required bind:value={$draft.spentOn} class="{field} w-40" />
    </label>
  </div>

  <div class="flex flex-wrap items-end gap-3">
    <label class="flex min-w-48 flex-1 flex-col gap-1 text-[13px] text-gray-600">
      What did you do?
      <input type="text" bind:value={$draft.comments} class={field} />
    </label>
    <button
      type="submit"
      disabled={$saving || $activities.length === 0}
      class="min-h-10 rounded-lg bg-blue-600 px-5 font-semibold text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-60"
    >
      {$saving ? 'Logging…' : hours === null ? 'Log time' : `Log ${formatClock(hours)}`}
    </button>
  </div>

  {#if $activitiesError}<p role="alert" class="text-sm text-red-800">The activities cannot be loaded: {$activitiesError}</p>{/if}
  {#if $saveError}<p role="alert" class="text-sm text-red-800">{$saveError}</p>{/if}
  <p role="status" class="text-sm text-blue-700 empty:hidden">{$saved}</p>
</form>
