<script lang="ts">
  import { activeServer, serversById } from '../lib/store';
  import { discardTimer, reviewTimer, startTimer, timers, type TaskTimer } from '../lib/timers';
  import { openTask } from '../lib/views';
  import TimerClock from './TimerClock.svelte';
  import TimerPicker from './TimerPicker.svelte';

  // The timers, on every screen of every window, in the same place in every theme: the one that runs, those with time that
  // is not logged yet, and the way to start one. It is one line, so that it does not take the screen of a phone; the
  // others open under it.

  let showAll = false;
  /** The timer that the user is asked about before it is discarded */
  let confirming: string | null = null;
  /** Whether the user is choosing a task to start on */
  let picking = false;
  let root: HTMLElement;
  let trigger: HTMLButtonElement;

  const keyOf = ({ serverId, taskId }: TaskTimer) => `${serverId}:${taskId}`;

  $: running = $timers.find((timer) => timer.running);
  $: shown = showAll ? $timers : $timers.slice(0, 1);
  $: hidden = $timers.length - 1;
  $: canStart = Boolean($activeServer?.apiToken);
  $: if (!canStart) picking = false;

  function closePicker({ restoreFocus = false } = {}) {
    picking = false;
    if (restoreFocus) trigger?.focus();
  }

  function handleWindowClick(event: MouseEvent) {
    if (picking && !event.composedPath().includes(root)) closePicker();
  }

  /** Control+Shift+S stops the timer that runs, or chooses a task to start on. */
  function handleWindowKeydown(event: KeyboardEvent) {
    if (picking && event.key === 'Escape') {
      closePicker({ restoreFocus: true });
    } else if (event.key.toLowerCase() === 's' && event.shiftKey && (event.ctrlKey || event.metaKey) && !event.repeat) {
      event.preventDefault();
      if (running && $serversById.has(running.serverId)) reviewTimer(running);
      else if (canStart) picking = true;
    }
  }

  const button =
    'min-h-9 rounded-md border border-blue-300 bg-white px-3 font-medium text-blue-900 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
  const quiet = 'min-h-9 rounded-md px-2 text-blue-900 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
</script>

<svelte:window on:click={handleWindowClick} on:keydown={handleWindowKeydown} />

{#if $timers.length > 0 || canStart}
  <div bind:this={root} class="relative shrink-0 border-b text-sm text-gray-900 {running ? 'border-blue-200 bg-blue-50' : 'border-gray-200 bg-gray-50'}">
    <section aria-label="Timers" class="flex max-h-[40vh] items-start gap-1.5 overflow-y-auto px-4 py-1">
      {#if $timers.length === 0}
        <p class="flex min-h-9 flex-1 items-center text-gray-600">No timer is running</p>
      {:else}
        <ul class="flex min-w-0 flex-1 flex-col gap-1">
          {#each shown as timer (keyOf(timer))}
            {@const name = `#${timer.taskId} ${timer.subject}`}
            {@const onServer = $serversById.has(timer.serverId)}
            <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <div class="flex min-w-0 flex-[1_1_8rem] items-center gap-2">
                <span aria-hidden="true" class="h-2.5 w-2.5 shrink-0 rounded-full {timer.running ? 'bg-red-600' : 'border-2 border-gray-500'}"></span>
                <strong class="shrink-0"><TimerClock {timer} /></strong>
                {#if onServer}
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
                {:else if onServer && timer.running}
                  <button type="button" aria-label="Stop the timer on {name}" aria-keyshortcuts="Control+Shift+S" title="Stop (Ctrl+Shift+S)" class={button} on:click={() => reviewTimer(timer)}>Stop</button>
                {:else}
                  {#if onServer}
                    <button type="button" aria-label="Log the time on {name}" class={button} on:click={() => reviewTimer(timer)}>Log time</button>
                    <button type="button" aria-label="Continue the timer on {name}" class={quiet} on:click={() => startTimer(timer)}>Continue</button>
                  {/if}
                  <button type="button" aria-label="Discard the time on {name}" class={quiet} on:click={() => (confirming = keyOf(timer))}>Discard</button>
                {/if}
                {#if timer === $timers[0] && hidden > 0}
                  <button type="button" aria-expanded={showAll} aria-label={showAll ? 'Show less' : `${hidden} more to log`} class={quiet} on:click={() => (showAll = !showAll)}>{showAll ? 'Less' : `${hidden} more`}</button>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
      {#if canStart}
        {@const label = running ? 'Switch task' : 'Start a timer'}
        <button
          type="button"
          bind:this={trigger}
          aria-label={label}
          aria-expanded={picking}
          aria-controls="timer-picker"
          aria-keyshortcuts={running ? undefined : 'Control+Shift+S'}
          title={running ? 'Start on another task. This one keeps its time.' : 'Start a timer (Ctrl+Shift+S)'}
          class="{button} flex shrink-0 items-center gap-1.5"
          on:click={() => (picking = !picking)}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" class="h-3.5 w-3.5 fill-current">
            <!-- A triangle beside a stopped timer would look like the way to continue that one. -->
            {#if running}<path d="M10.5 1.5 14 5l-3.5 3.5V6H3V4h7.5zM5.5 7.5 2 11l3.5 3.5V12H13v-2H5.5z" />{:else if $timers.length > 0}<path d="M7 3h2v4h4v2H9v4H7V9H3V7h4z" />{:else}<path d="M4 2.5v11l9-5.5z" />{/if}
          </svg>
          <!-- Beside a timer on a phone there is room for the picture only. -->
          <span class={$timers.length > 0 ? 'hidden sm:inline' : ''}>{label}</span>
        </button>
      {/if}
    </section>
    {#if picking && $activeServer}
      <!-- Not in the section, which would cut it off where it scrolls. -->
      <div
        id="timer-picker"
        role="region"
        aria-label="Start a timer"
        class="absolute right-2 top-full z-50 mt-1 max-h-[60vh] w-96 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg"
      >
        <TimerPicker server={$activeServer} onStart={() => closePicker({ restoreFocus: true })} />
      </div>
    {/if}
  </div>
{/if}
