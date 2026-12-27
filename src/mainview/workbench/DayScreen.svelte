<script lang="ts">
  import type { RedmineIssue, RedmineReference, RedmineTimeEntry } from '../../core/redmine/types';
  import { addDays, formatClock, fromDateKey, sumHours, weekOf } from '../lib/calendar';
  import { redmineChanges } from '../lib/data-changes';
  import { createDayScreen, createTaskTitles } from '../lib/day-screen';
  import type { ServerConnection } from '../lib/store';
  import { describeDue, findTasks, groupTasksByDue, taskNumber } from '../lib/todo';
  import { today } from '../lib/today';
  import { openLogEntry, openTask } from '../lib/views';
  import { hoursPerDay } from '../lib/work-day';
  import { projectColor } from '../lib/project-colors';

  // The home of this theme: a day, and the time the user logged in it, as a block to fill. Redmine keeps the day and the
  // hours of an entry and not when it was, so the blocks have a size and no clock.

  export let server: ServerConnection;
  export let project: RedmineReference | null;
  /** The user's open tasks, in the chosen project if there is one */
  export let tasks: RedmineIssue[];
  export let tasksLoading: boolean;

  const HALF_HOUR = 0.5;
  const PIXELS_PER_HOUR = 44;
  const SHOWN_TASKS = 20;

  const { entries, loading, error, adding, saveError, show, setHours, addTime, remove } = createDayScreen();
  const { titles, load: loadTitles } = createTaskTitles();

  /** The day the user went to, or null while they are on today, which then moves on at midnight. */
  let chosen: string | null = null;
  let query = '';
  let showAll = false;
  /** The entry that the user is asked about before it is removed */
  let confirming: number | null = null;

  $: day = chosen ?? $today;
  $: monday = weekOf(day)[0];
  $: void $redmineChanges, show(server, monday, addDays(monday, 6));
  $: reload = () => show(server, monday, addDays(monday, 6));

  $: taskById = new Map(tasks.map((task) => [task.id, task]));
  // The titles of tasks that are not on the list are asked for once the list is there.
  $: if (!tasksLoading) void loadTitles(server, $entries.flatMap((entry) => entry.issue?.id ?? []), new Set(taskById.keys()));

  $: hoursOn = (key: string) => sumHours($entries.filter((entry) => entry.spent_on === key));
  const isWeekend = (key: string) => [0, 6].includes(fromDateKey(key).getDay());
  // A weekend day is there when it has something to say.
  $: week = weekOf(day)
    .map((key) => ({ key, hours: hoursOn(key) }))
    .filter(({ key, hours }) => !isWeekend(key) || hours > 0 || key === day || key === $today);

  $: dayEntries = $entries.filter((entry) => entry.spent_on === day).sort((a, b) => a.id - b.id);
  $: total = hoursOn(day);
  $: gap = isWeekend(day) ? 0 : Math.max(0, $hoursPerDay - total);

  // What the user worked on this week is what they are most likely to log again, so it comes first.
  $: recent = new Set($entries.flatMap((entry) => entry.issue?.id ?? []));
  $: byDue = groupTasksByDue(findTasks(tasks, query), $today).flatMap((group) => group.tasks);
  $: found = [...byDue.filter((task) => recent.has(task.id)), ...byDue.filter((task) => !recent.has(task.id))];
  $: listed = showAll ? found : found.slice(0, SHOWN_TASKS);
  $: number = taskNumber(query);
  $: other = number !== null && !taskById.has(number) ? number : null;

  const go = (key: string) => {
    chosen = key === $today ? null : key;
    confirming = null;
  };

  const write = (key: string, options: Intl.DateTimeFormatOptions) => fromDateKey(key).toLocaleDateString(undefined, options);

  $: titleOf = (entry: RedmineTimeEntry) =>
    entry.issue ? (taskById.get(entry.issue.id)?.subject ?? $titles[entry.issue.id] ?? `Task #${entry.issue.id}`) : `Time on ${entry.project.name}`;

  const plain = 'min-h-10 rounded-lg border border-gray-400 bg-white px-3 font-semibold hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60';
  const onBlock = 'rounded-lg hover:bg-black/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-current';
</script>

<div class="mx-auto flex max-w-6xl flex-col gap-6 text-[15px] text-gray-900" aria-busy={$loading}>
  <section aria-label="Week" class="flex flex-col gap-2">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="font-semibold">{write(monday, { day: 'numeric', month: 'long' })} to {write(addDays(monday, 6), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <div class="flex gap-1.5">
        <button type="button" aria-label="Previous week" class={plain} on:click={() => go(addDays(day, -7))}>‹</button>
        <button type="button" class={plain} disabled={day === $today} on:click={() => go($today)}>Today</button>
        <button type="button" aria-label="Next week" class={plain} on:click={() => go(addDays(day, 7))}>›</button>
      </div>
    </div>
    <div class="grid gap-1.5" style="grid-template-columns: repeat({week.length}, minmax(0, 1fr))">
      {#each week as { key, hours } (key)}
        <button
          type="button"
          aria-pressed={key === day}
          aria-label="{write(key, { weekday: 'long', day: 'numeric', month: 'long' })}, {formatClock(hours)} logged"
          class="flex min-w-0 flex-col gap-1.5 rounded-xl border-2 px-2 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 md:px-3 {key === day ? 'border-gray-900 bg-white' : 'border-transparent bg-gray-100 hover:bg-gray-200'}"
          on:click={() => go(key)}
        >
          <span class="flex w-full flex-wrap justify-between gap-x-2">
            <span class={key === $today ? 'font-bold' : 'font-medium'}><span class="block md:inline">{write(key, { weekday: 'short' })}</span> {fromDateKey(key).getDate()}</span>
            <span class="text-sm text-gray-600">{formatClock(hours)}</span>
          </span>
          <span class="block h-1.5 w-full overflow-hidden rounded-full bg-gray-300">
            <span class="block h-full bg-blue-600" style="width: {Math.min(100, (hours / $hoursPerDay) * 100)}%"></span>
          </span>
        </button>
      {/each}
    </div>
  </section>

  {#if $error}
    <div role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
      <span>Could not load your time from {server.name}: {$error}</span>
      <button type="button" class="rounded-lg border border-red-300 bg-white px-3 py-1 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={reload}>Try again</button>
    </div>
  {/if}
  {#if $saveError}<p role="alert" class="rounded-lg bg-red-50 p-3 text-sm text-red-800">{$saveError}</p>{/if}

  <div class="flex flex-wrap items-start gap-x-10 gap-y-8">
    <section aria-labelledby="day-heading" class="flex min-w-0 flex-[3_1_20rem] flex-col gap-3">
      <div class="flex flex-wrap items-baseline justify-between gap-x-5">
        <h2 id="day-heading" class="text-[28px] font-bold leading-tight tracking-tight">
          {day === $today ? 'Today' : write(day, { weekday: 'long' })}
          <span class="text-base font-normal tracking-normal text-gray-600">{write(day, { day: 'numeric', month: 'long' })}</span>
        </h2>
        <p aria-live="polite"><strong>{formatClock(total)}</strong> of {formatClock($hoursPerDay)} logged</p>
      </div>

      {#if dayEntries.length > 0}
        <ul class="flex flex-col gap-1.5">
          {#each dayEntries as entry (entry.id)}
            {@const color = projectColor(entry.project.id)}
            {@const title = titleOf(entry)}
            <li
              class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 rounded-xl py-2.5 pl-4 pr-2"
              style="min-height: {Math.max(84, entry.hours * PIXELS_PER_HOUR)}px; background: {color.block}; color: {color.text}"
            >
              <div class="flex min-w-0 flex-[1_1_11rem] flex-col gap-0.5">
                {#if entry.issue}
                  {@const taskId = entry.issue.id}
                  <button type="button" class="self-start break-words text-left font-bold leading-snug hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-current" on:click={() => openTask(server.id, taskId)}>{title}</button>
                {:else}
                  <strong class="leading-snug">{title}</strong>
                {/if}
                <p class="break-words text-sm">{entry.project.name}{entry.issue ? ` · #${entry.issue.id}` : ''} · {entry.activity.name}{entry.comments ? ` · ${entry.comments}` : ''}</p>
                <div class="-ml-2 flex flex-wrap text-sm">
                  {#if confirming === entry.id}
                    <span class="px-2 py-1">Remove this time?</span>
                    <button type="button" class="{onBlock} px-2 py-1 font-semibold" on:click={() => { confirming = null; void remove(entry); }}>Remove</button>
                    <button type="button" class="{onBlock} px-2 py-1" on:click={() => (confirming = null)}>Keep</button>
                  {:else}
                    <button type="button" aria-label="Details of the time on {title}" class="{onBlock} px-2 py-1" on:click={() => openLogEntry(server.id, entry.id)}>Details</button>
                    <button type="button" aria-label="Remove the time on {title}" class="{onBlock} px-2 py-1" on:click={() => (confirming = entry.id)}>Remove</button>
                  {/if}
                </div>
              </div>
              <div class="flex items-center">
                <button type="button" aria-label="Take 30 minutes off {title}" disabled={entry.hours <= HALF_HOUR} class="{onBlock} h-10 w-10 text-xl disabled:opacity-40" on:click={() => setHours(entry, entry.hours - HALF_HOUR)}>−</button>
                <strong class="min-w-12 text-center text-lg">{formatClock(entry.hours)}</strong>
                <button type="button" aria-label="Add 30 minutes to {title}" class="{onBlock} h-10 w-10 text-xl" on:click={() => setHours(entry, entry.hours + HALF_HOUR)}>+</button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}

      {#if $loading && dayEntries.length === 0}
        <p role="status" class="text-gray-600">Loading your time…</p>
      {:else if gap > 0 && !$error}
        <!-- As tall as the time it stands for, where the tasks are beside it and not under it. -->
        <div class="flex flex-col justify-center gap-0.5 rounded-xl border-2 border-dashed border-gray-400 p-4 min-[960px]:min-h-(--gap)" style="--gap: {Math.min(gap * PIXELS_PER_HOUR, 260)}px">
          <strong class="text-lg">{formatClock(gap)} still to log</strong>
          <span class="text-gray-600">Add time from a task on this page.</span>
        </div>
      {:else if dayEntries.length === 0 && !$error}
        <p class="text-gray-600">Nothing is logged on this day.</p>
      {/if}
    </section>

    <section aria-labelledby="day-tasks-heading" class="flex min-w-0 flex-[2_1_18rem] flex-col gap-3">
      <h2 id="day-tasks-heading" class="text-xl font-bold leading-tight">What did you work on?</h2>
      <label class="flex flex-col gap-1 text-[13px] text-gray-600">
        Find a task{project ? ` in ${project.name}` : ''}
        <input
          type="search"
          placeholder="Title or number"
          bind:value={query}
          class="min-h-10 rounded-lg border border-gray-400 bg-white px-3 text-[15px] text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </label>

      <ul class="flex flex-col divide-y divide-gray-200">
        {#each listed as task (task.id)}
          <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <div class="min-w-0 flex-[1_1_9rem]">
              <button type="button" class="break-words text-left font-semibold leading-snug hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(server.id, task.id)}>{task.subject}</button>
              <p class="flex flex-wrap items-center gap-x-1.5 text-[13px] text-gray-600">
                <span aria-hidden="true" class="h-2 w-2 rounded-[2px]" style="background: {projectColor(task.project.id).dot}"></span>
                {task.project.name}
                {#if task.due_date}<span class={task.due_date < $today ? 'text-red-800' : ''}>{task.due_date < $today ? '' : 'due '}{describeDue(task.due_date, $today)}</span>{/if}
              </p>
            </div>
            <div class="flex gap-1.5">
              {#each [0.5, 1] as hours (hours)}
                <button type="button" aria-label="Log {formatClock(hours)} on {task.subject}" disabled={$adding[task.id]} class={plain} on:click={() => addTime(task.id, day, hours)}>+{formatClock(hours)}</button>
              {/each}
            </div>
          </li>
        {/each}
        {#if other !== null}
          <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <button type="button" class="text-left font-semibold text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(server.id, other)}>Open task #{other}</button>
            <span class="text-[13px] text-gray-600">Not on your list</span>
          </li>
        {/if}
      </ul>
      {#if listed.length < found.length}
        <button type="button" class="{plain} self-start" on:click={() => (showAll = true)}>Show all {found.length} tasks</button>
      {:else if found.length === 0 && other === null && !tasksLoading}
        <p class="text-gray-600">{query.trim() ? 'No open task matches. Try its number.' : 'No open tasks are assigned to you here.'}</p>
      {/if}
    </section>
  </div>
</div>
