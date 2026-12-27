<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import type { RedmineIssue, RedmineReference } from '../../core/redmine/types';
  import type { TaskStatus } from '../../shared/backend';
  import { createBoardScreen, type BoardColumn } from '../lib/board-screen';
  import { formatClock, sumHours, weekOf } from '../lib/calendar';
  import { createCardDrag } from '../lib/card-drag';
  import { redmineChanges, taskChanges } from '../lib/data-changes';
  import { createDayScreen } from '../lib/day-screen';
  import { media } from '../lib/media';
  import type { ServerConnection } from '../lib/store';
  import { today } from '../lib/today';
  import { findTasks, taskNumber } from '../lib/todo';
  import { openTask, taskView } from '../lib/views';
  import { hoursPerDay } from '../lib/work-day';
  import TaskCard from './TaskCard.svelte';

  // The user's open tasks as cards, in a column for each status. A card is dragged to another column, or moved with its
  // "Move" button. A phone shows one column at a time.

  export let server: ServerConnection;
  export let project: RedmineReference | null;
  /** The task or log entry beside the board */
  export let selected: string | null;

  const { columns, statuses, statusesError, loading, error, placed, saveError, moved, show, move, undo } = createBoardScreen();
  const { entries, saveError: logError, error: dayError, show: showDays, addTime } = createDayScreen();
  const severalColumns = media('(min-width: 768px)');

  let query = '';
  let scroller: HTMLElement | null = null;
  let status: HTMLElement;
  /** The column on show on a phone, or null for the first one with a task */
  let chosen: number | null = null;

  // Read again after a write in this window: the tasks when a task was changed, the time after any.
  $: reload = () => void show(server, project?.id);
  $: void $taskChanges, reload();
  // The whole week, so that a new entry gets the activity the user used last.
  $: week = weekOf($today);
  $: void $redmineChanges, showDays(server, week[0], week[6]);

  $: todayEntries = $entries.filter((entry) => entry.spent_on === $today);
  $: hoursToday = sumHours(todayEntries);
  $: hoursOn = todayEntries.reduce<Record<number, number>>((sums, { issue, hours }) => {
    if (issue) sums[issue.id] = (sums[issue.id] ?? 0) + hours;
    return sums;
  }, {});

  /** A status without a task, and one that closes a task, is a strip to drop a card on. */
  const isStrip = ({ status: { closed }, tasks }: BoardColumn) => closed || tasks.length === 0;

  $: found = $columns.map((column) => ({ ...column, isStrip: isStrip(column), tasks: findTasks(column.tasks, query) }));
  $: total = $columns.reduce((sum, { status: { closed }, tasks }) => (closed ? sum : sum + tasks.length), 0);
  $: matches = found.reduce((sum, { status: { closed }, tasks }) => (closed ? sum : sum + tasks.length), 0);
  $: number = taskNumber(query);
  $: other = number !== null && !$columns.some(({ tasks }) => tasks.some((task) => task.id === number)) ? number : null;
  $: phoneColumns = found.filter(({ status: { closed } }) => !closed);
  $: phoneColumn = phoneColumns.find((column) => column.status.id === chosen) ?? phoneColumns.find(({ tasks }) => tasks.length > 0) ?? phoneColumns[0];

  const { drag, press, stop } = createCardDrag<RedmineIssue>({
    scroller: () => scroller,
    drop: (task, target) => {
      const to = $statuses.find(({ id }) => String(id) === target);
      if (to) void move(task, to);
    },
  });
  onDestroy(stop);
  $: over = (id: number) => $drag?.over === String(id) && $drag.item.status.id !== id;

  /** Moved with the button: the keyboard goes along with the card, or to the message when the card is gone. */
  async function moveByButton(task: RedmineIssue, to: TaskStatus) {
    const moving = move(task, to);
    await tick();
    (document.getElementById(`card-${task.id}`) ?? status).focus();
    await moving;
  }

  const field = 'min-h-10 rounded-lg border border-gray-400 bg-white px-3 text-[15px] text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500';
</script>

<div class="relative flex h-full min-h-0 flex-col gap-3 pt-3 text-[15px] text-gray-900" aria-busy={$loading}>
  <div class="flex flex-wrap items-center gap-x-5 gap-y-2 px-4">
    <h2 class="sr-only">Board</h2>
    <input type="search" aria-label="Find a task" placeholder="Find a task" bind:value={query} class="{field} w-44 max-w-full" />
    {#if other !== null}
      <button type="button" class="min-h-10 rounded-lg border border-gray-400 bg-white px-3 font-semibold text-blue-700 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(server.id, other)}>
        Open task #{other}
      </button>
    {/if}
    {#if !$error && !($loading && total === 0)}
      <p class="text-gray-600">{query.trim() ? `${matches} of ${total}` : total} open {total === 1 ? 'task' : 'tasks'}</p>
    {/if}
    {#if !$dayError}
      <div class="flex items-center gap-2 md:ml-auto">
        <p><span class="text-gray-600">Today</span> <strong>{formatClock(hoursToday)}</strong> <span class="text-gray-600">of {formatClock($hoursPerDay)}</span></p>
        <div aria-hidden="true" class="h-1.5 w-20 overflow-hidden rounded-full bg-gray-300">
          <div class="h-full bg-blue-600" style="width: {Math.min(100, (hoursToday / $hoursPerDay) * 100)}%"></div>
        </div>
      </div>
    {/if}
  </div>

  {#if $error}
    <div role="alert" class="mx-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
      <span>Could not load your tasks from {server.name}: {$error}</span>
      <button type="button" class="rounded-lg border border-red-300 bg-white px-3 py-1 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={reload}>Try again</button>
    </div>
  {:else if $loading && total === 0}
    <p role="status" class="px-4 text-gray-600">Loading your tasks…</p>
  {:else if total === 0}
    <p class="px-4 text-gray-600">No open tasks are assigned to you{project ? ` in ${project.name}` : ''}.</p>
  {/if}
  {#if $statusesError}
    <div role="alert" class="mx-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
      <span>Tasks cannot be moved, because the statuses of {server.name} could not be loaded: {$statusesError}</span>
      <button type="button" class="rounded-lg border border-red-300 bg-white px-3 py-1 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={reload}>Try again</button>
    </div>
  {/if}
  {#each [$saveError, $logError].filter(Boolean) as message (message)}
    <p role="alert" class="mx-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{message}</p>
  {/each}
  {#snippet card(task: RedmineIssue)}
    <TaskCard
      {task}
      statuses={$statuses}
      hoursToday={hoursOn[task.id] ?? 0}
      selected={selected === taskView(server.id, task.id)}
      held={$drag?.item.id === task.id}
      moving={task.id in $placed}
      showProject={project === null}
      onOpen={() => openTask(server.id, task.id)}
      onLog={() => void addTime(task.id, $today, 0.5)}
      onMove={(to) => void moveByButton(task, to)}
      on:pointerdown={(event) => { if (!(task.id in $placed)) press(event, task); }}
    />
  {/snippet}

  {#if $severalColumns}
    <div bind:this={scroller} class="flex min-h-0 flex-1 gap-2.5 overflow-x-auto px-4 {$moved ? 'pb-16' : 'pb-4'}">
      {#each found as column (column.status.id)}
        {@const { status: { id, name, closed }, tasks } = column}
        {#if column.isStrip}
          <section
            aria-label={name}
            data-drop={id}
            title={closed ? `Drop a task here to close it as ${name}` : name}
            class="flex w-10 shrink-0 flex-col items-center rounded-xl border-2 py-3 text-sm font-semibold {over(id) ? 'border-blue-600 bg-blue-100' : closed ? 'border-dashed border-gray-400 text-gray-600' : 'border-transparent bg-gray-100 text-gray-600'}"
          >
            <h3 class="whitespace-nowrap [writing-mode:vertical-rl]">{#if closed}<span aria-hidden="true">✓</span>{/if} {name}</h3>
          </section>
        {:else}
          <section
            aria-label={name}
            data-drop={id}
            class="flex min-w-56 max-w-lg flex-1 flex-col rounded-xl border-2 bg-gray-100 {over(id) ? 'border-blue-600' : 'border-transparent'}"
          >
            <h3 class="flex justify-between gap-2 px-3 pb-2 pt-2.5 font-semibold">
              <span class="min-w-0 truncate">{name}</span>
              <span class="font-normal text-gray-600">{tasks.length} <span class="sr-only">{tasks.length === 1 ? 'task' : 'tasks'}</span></span>
            </h3>
            <ul class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 pt-0.5">
              {#each tasks as task (task.id)}{@render card(task)}{/each}
            </ul>
          </section>
        {/if}
      {/each}
    </div>
  {:else if phoneColumn}
    <div role="group" aria-label="Status" class="flex shrink-0 gap-2 overflow-x-auto px-4 py-0.5">
      {#each phoneColumns as { status: { id, name }, tasks } (id)}
        <button
          type="button"
          aria-pressed={phoneColumn.status.id === id}
          class="min-h-10 shrink-0 rounded-full border px-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 {phoneColumn.status.id === id ? 'border-blue-600 bg-blue-600 font-semibold text-white' : 'border-gray-400 bg-white'}"
          on:click={() => (chosen = id)}
        >
          {name} {tasks.length}
        </button>
      {/each}
    </div>
    <ul aria-label={phoneColumn.status.name} class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-gray-100 p-3 {$moved ? 'pb-16' : ''}">
      {#each phoneColumn.tasks as task (task.id)}
        {@render card(task)}
      {:else}
        <li class="text-gray-600">No {query.trim() ? 'task like this' : 'tasks'} in {phoneColumn.status.name}.</li>
      {/each}
    </ul>
  {/if}

  <!-- Over the bottom of the board, so that the cards do not jump right after one is dropped. -->
  <div class="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center px-4">
    <div
      bind:this={status}
      tabindex="-1"
      role="status"
      class="pointer-events-auto flex min-w-0 items-center gap-x-2 rounded-lg text-sm text-white focus:outline-none {$moved ? 'bg-gray-800 px-3 py-0.5 shadow-lg' : ''}"
    >
      {#if $moved}
        <span class="min-w-0 break-words py-2">“{$moved.task.subject}” is now {$moved.to.name}.</span>
        <button type="button" class="min-h-9 rounded-md px-2 font-semibold underline hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-white" on:click={undo}>Undo</button>
        <button type="button" class="min-h-9 rounded-md px-2 hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-white" on:click={() => moved.set(null)}>Dismiss</button>
      {/if}
    </div>
  </div>
</div>

{#if $drag}
  <!-- What the pointer holds. The card itself stays in its column until it is dropped. -->
  <div
    aria-hidden="true"
    class="pointer-events-none fixed left-0 top-0 z-50 rounded-lg border border-blue-600 bg-white px-3 py-2.5 text-[15px] font-semibold leading-snug text-gray-900 shadow-lg"
    style="width: {$drag.width}px; transform: translate({$drag.x - $drag.dx}px, {$drag.y - $drag.dy}px) rotate(1.5deg)"
  >
    {$drag.item.subject}
  </div>
{/if}
