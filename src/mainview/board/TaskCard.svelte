<script lang="ts">
  import type { RedmineIssue } from '../../core/redmine/types';
  import type { TaskStatus } from '../../shared/backend';
  import { formatClock } from '../lib/calendar';
  import { projectColor } from '../lib/project-colors';
  import { today } from '../lib/today';
  import { describeDue } from '../lib/todo';

  export let task: RedmineIssue;
  /** Where it can be moved to */
  export let statuses: readonly TaskStatus[];
  /** The hours logged on it today */
  export let hoursToday: number;
  /** Whether it is the task beside the board */
  export let selected: boolean;
  /** Whether the pointer holds it */
  export let held: boolean;
  /** Whether it is on its way to another status */
  export let moving: boolean;
  /** Whether the project is named: not when the board shows a single one */
  export let showProject: boolean;
  export let onOpen: () => void;
  export let onLog: () => void;
  export let onMove: (status: TaskStatus) => void;

  let choosing = false;

  $: others = statuses.filter((status) => status.id !== task.status.id);
  $: overdue = Boolean(task.due_date && task.due_date < $today);

  function choose(status: TaskStatus) {
    choosing = false;
    onMove(status);
  }

  const small = 'min-h-8 rounded-md px-2 font-semibold text-blue-700 hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60';
</script>

<!-- A click anywhere on the card opens it; for the keyboard and screen readers that is the button with its title. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<li
  aria-busy={moving}
  class="flex cursor-pointer select-none flex-col gap-1.5 rounded-lg border bg-white px-3 pb-1.5 pt-2.5 text-[15px] shadow-xs {selected ? 'border-blue-600 ring-1 ring-blue-600' : 'border-gray-300 hover:border-gray-400'} {held ? 'opacity-40' : moving ? 'opacity-70' : ''}"
  on:pointerdown
  on:click={onOpen}
>
  <button
    type="button"
    id="card-{task.id}"
    aria-current={selected ? 'true' : undefined}
    class="cursor-pointer break-words text-left font-semibold leading-snug focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    on:click|stopPropagation={onOpen}>{task.subject}</button
  >
  <p class="break-words text-[13px] text-gray-600">
    {#if showProject}<span aria-hidden="true" class="mr-1.5 inline-block h-2 w-2 rounded-[2px]" style="background: {projectColor(task.project.id).dot}"></span>{`${task.project.name} · `}{/if}#{task.id} · {task.priority.name}
  </p>
  <div class="flex flex-wrap items-center justify-between gap-x-2 text-[13px]">
    <span class={overdue ? 'font-semibold text-red-800' : 'text-gray-600'}>
      {#if task.due_date}{overdue ? '' : 'Due '}{describeDue(task.due_date, $today)}{/if}
    </span>
    <span data-no-drag class="-mr-2 ml-auto flex items-center">
      {#if hoursToday > 0}<span class="px-1 text-gray-600">{formatClock(hoursToday)} today</span>{/if}
      <button type="button" aria-label="Log 0:30 on {task.subject}" title="Logs half an hour today" class={small} on:click|stopPropagation={onLog}>+0:30</button>
      {#if others.length > 0}
        <button type="button" aria-label="Move {task.subject}" aria-expanded={choosing} disabled={moving} class={small} on:click|stopPropagation={() => (choosing = !choosing)}>Move</button>
      {/if}
    </span>
  </div>
  {#if choosing && !moving}
    <!-- In the card and not over it, so a column that scrolls does not cut it off. -->
    <div data-no-drag role="group" aria-label="Move {task.subject} to" class="mb-1 flex flex-col border-t border-gray-200 pt-1">
      {#each others as status (status.id)}
        <button
          type="button"
          class="min-h-9 rounded-md px-2 text-left hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          on:click|stopPropagation={() => choose(status)}
        >
          {status.name}{#if status.closed}&nbsp;<span class="text-gray-600">· closes it</span>{/if}
        </button>
      {/each}
    </div>
  {/if}
</li>
