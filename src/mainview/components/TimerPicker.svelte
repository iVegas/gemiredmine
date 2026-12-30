<script lang="ts">
  import { onMount } from 'svelte';
  import { addDays } from '../lib/calendar';
  import { createMyTasks, createRangeLog, createTaskLookup } from '../lib/screen-data';
  import type { ServerConnection } from '../lib/store';
  import { startTimer, timers } from '../lib/timers';
  import { findTasks, groupTasksByDue, taskNumber } from '../lib/todo';
  import { today } from '../lib/today';

  // Chooses a task and starts its timer, from any screen: the user's own tasks, or any task by its number.

  export let server: ServerConnection;
  /** Called when a timer was started */
  export let onStart: () => void;

  const SHOWN_TASKS = 20;
  const RECENT_DAYS = 7;

  const { data: tasks, loading, error, load } = createMyTasks();
  const { data: logged, load: loadLogged } = createRangeLog();
  const { data: looked, loading: looking, error: lookError, load: lookUp } = createTaskLookup();

  let query = '';
  /** The number that was looked for and is no task the user can see */
  let missing: number | null = null;
  let input: HTMLInputElement;

  $: void load(server);
  $: void loadLogged(server, addDays($today, -RECENT_DAYS), $today);
  onMount(() => input.focus());

  $: running = $timers.find((timer) => timer.running && timer.serverId === server.id)?.taskId;
  // What the user logged time on lately is what they are most likely to go on with, so it comes first.
  $: recent = new Set($logged.flatMap((entry) => entry.issue?.id ?? []));
  $: byDue = groupTasksByDue(findTasks($tasks, query), $today).flatMap((group) => group.tasks).filter((task) => task.id !== running);
  $: found = [...byDue.filter((task) => recent.has(task.id)), ...byDue.filter((task) => !recent.has(task.id))];
  $: number = taskNumber(query);
  $: other = number !== null && number !== running && !$tasks.some((task) => task.id === number) ? number : null;

  function start(task: { id: number; subject: string }) {
    startTimer({ serverId: server.id, taskId: task.id, subject: task.subject });
    onStart();
  }

  /** Starts on a task that is not on the list. Its title is asked for first, so no timer runs on a task that is not there. */
  async function startByNumber(id: number) {
    missing = null;
    await lookUp(server, id);
    if ($looked?.id === id) start($looked);
    else if (!$lookError) missing = id;
  }

  function submit() {
    if (other !== null) void startByNumber(other);
    else if (query.trim() !== '' && found.length > 0) start(found[0]);
  }

  const row = 'flex w-full min-w-0 flex-col rounded-md px-2 py-1.5 text-left hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 disabled:opacity-60';
</script>

<form class="flex flex-col gap-2 p-3" aria-busy={$loading || $looking} on:submit|preventDefault={submit}>
  <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
    Which task are you working on?
    <input
      bind:this={input}
      type="search"
      placeholder="Title or number"
      autocomplete="off"
      bind:value={query}
      class="min-h-10 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
    />
  </label>

  {#if $error}
    <p role="alert" class="text-sm text-red-700">Could not load your tasks from {server.name}: {$error}</p>
  {:else if $loading && $tasks.length === 0}
    <p role="status" class="text-sm text-gray-600">Loading your tasks…</p>
  {/if}

  {#if other !== null}
    <button type="button" disabled={$looking} class="{row} font-medium text-blue-700" on:click={() => startByNumber(other)}>Start on task #{other}</button>
    {#if $lookError}
      <p role="alert" class="text-sm text-red-700">Could not load task #{other}: {$lookError}</p>
    {:else if missing === other}
      <p role="alert" class="text-sm text-red-700">There is no task #{other} that you can see.</p>
    {/if}
  {/if}

  {#if found.length > 0}
    <ul aria-label="Your tasks" class="flex flex-col">
      {#each found.slice(0, SHOWN_TASKS) as task (task.id)}
        <li>
          <button type="button" class={row} on:click={() => start(task)}>
            <span class="w-full truncate text-sm font-medium text-gray-900">{task.subject}</span>
            <span class="w-full truncate text-xs text-gray-600">#{task.id} · {task.project.name}{recent.has(task.id) ? ' · worked on lately' : ''}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if found.length > SHOWN_TASKS}<p class="px-2 text-xs text-gray-600">{found.length - SHOWN_TASKS} more. Type to find one.</p>{/if}
  {:else if !$loading && !$error && other === null}
    <p class="text-sm text-gray-600">{$tasks.length > 0 ? 'No open task of yours matches.' : 'No open tasks are assigned to you. Type the number of any task.'}</p>
  {/if}
</form>
