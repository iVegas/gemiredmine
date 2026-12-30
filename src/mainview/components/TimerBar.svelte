<script lang="ts">
  import { serversById } from '../lib/store';
  import { discardTimer, reviewTimer, startTimer, timers, type TaskTimer } from '../lib/timers';
  import { openTask } from '../lib/views';
  import TimerClock from './TimerClock.svelte';

  // The timers, on every screen of the main window: the one that runs, and those with time that is not logged yet. One
  // line, so that it does not take the screen of a phone; the others open under it.

  let showAll = false;
  /** The timer that the user is asked about before it is discarded */
  let confirming: string | null = null;

  const keyOf = ({ serverId, taskId }: TaskTimer) => `${serverId}:${taskId}`;

  $: shown = showAll ? $timers : $timers.slice(0, 1);
  $: hidden = $timers.length - 1;

  const button =
    'min-h-9 rounded-md border border-blue-300 bg-white px-3 font-medium text-blue-900 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
  const quiet = 'min-h-9 rounded-md px-2 text-blue-900 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
</script>

{#if $timers.length > 0}
  <section aria-label="Timers" class="max-h-[40vh] shrink-0 overflow-y-auto border-b border-blue-200 bg-blue-50 px-4 py-1.5 text-sm text-gray-900">
    <ul class="flex flex-col gap-1.5">
      {#each shown as timer (keyOf(timer))}
        {@const name = `#${timer.taskId} ${timer.subject}`}
        <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div class="flex min-w-0 flex-[1_1_8rem] items-center gap-2">
            <span aria-hidden="true" class="h-2.5 w-2.5 shrink-0 rounded-full {timer.running ? 'bg-red-600' : 'border-2 border-gray-500'}"></span>
            <strong class="shrink-0"><TimerClock {timer} /></strong>
            {#if $serversById.has(timer.serverId)}
              <button type="button" title={name} class="min-h-9 min-w-0 truncate text-left hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(timer.serverId, timer.taskId)}>{name}</button>
            {:else}
              <!-- The time stays readable: the user may want to log it in another way. -->
              <span class="min-w-0 py-2">{name} <span class="text-gray-600">(its server was removed)</span></span>
            {/if}
          </div>
          <div class="ml-auto flex flex-wrap items-center gap-1.5">
            {#if confirming === keyOf(timer)}
              <span>Discard this time?</span>
              <button type="button" class={button} on:click={() => { confirming = null; discardTimer(timer); }}>Discard</button>
              <button type="button" class={quiet} on:click={() => (confirming = null)}>Keep</button>
            {:else}
              {@const onServer = $serversById.has(timer.serverId)}
              {#if onServer && timer.running}
                <button type="button" aria-label="Stop the timer on {name}" class={button} on:click={() => reviewTimer(timer)}>Stop</button>
              {:else}
                {#if onServer}
                  <button type="button" aria-label="Log the time on {name}" class={button} on:click={() => reviewTimer(timer)}>Log time</button>
                  <button type="button" aria-label="Continue the timer on {name}" class={quiet} on:click={() => startTimer(timer)}>Continue</button>
                {/if}
                <button type="button" aria-label="Discard the time on {name}" class={quiet} on:click={() => (confirming = keyOf(timer))}>Discard</button>
              {/if}
            {/if}
            {#if timer === $timers[0] && hidden > 0}
              <button type="button" aria-expanded={showAll} class={quiet} on:click={() => (showAll = !showAll)}>{showAll ? 'Show less' : `${hidden} more to log`}</button>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </section>
{/if}
