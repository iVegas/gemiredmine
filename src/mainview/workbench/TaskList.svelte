<script lang="ts">
  import type { RedmineIssue, RedmineReference } from '../../core/redmine/types';
  import type { ServerConnection } from '../lib/store';
  import { describeDue, findTasks, groupTasksByDue, taskNumber } from '../lib/todo';
  import { today } from '../lib/today';
  import { openTask, taskView } from '../lib/views';

  // The user's open tasks, by when they are due. The one that is open is marked.

  export let server: ServerConnection;
  export let project: RedmineReference | null;
  export let tasks: RedmineIssue[];
  export let loading: boolean;
  export let error: string;
  export let reload: () => void;
  /** The task or log entry beside the list */
  export let selected: string | null;

  let query = '';

  $: found = findTasks(tasks, query);
  $: groups = groupTasksByDue(found, $today);
  // Any task can be opened by its number, also one that is not assigned to the user.
  $: number = taskNumber(query);
  $: other = number !== null && !tasks.some((task) => task.id === number) ? number : null;
</script>

<div class="flex flex-col gap-4 px-3 py-5 text-[15px] text-gray-900" aria-busy={loading}>
  <div class="flex flex-col gap-3 px-2.5">
    <h2 class="text-[22px] font-bold leading-tight">My work</h2>
    <label class="flex flex-col gap-1 text-[13px] text-gray-600">
      Find a task
      <input
        type="search"
        placeholder="Title or number"
        bind:value={query}
        class="min-h-10 rounded-lg border border-gray-400 bg-white px-3 text-[15px] text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </label>
  </div>

  {#if error}
    <div role="alert" class="mx-2.5 flex flex-col items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-800">
      <span>Could not load your tasks from {server.name}: {error}</span>
      <button type="button" class="rounded-lg border border-red-300 bg-white px-3 py-1 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={reload}>Try again</button>
    </div>
  {:else if loading && tasks.length === 0}
    <p role="status" class="px-2.5 text-gray-600">Loading your tasks…</p>
  {/if}

  {#if other !== null}
    <button
      type="button"
      class="mx-2.5 min-h-10 rounded-lg border border-gray-400 bg-white px-3 text-left font-semibold text-blue-700 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      on:click={() => openTask(server.id, other)}
    >
      Open task #{other}
    </button>
  {/if}

  {#each groups as group (group.name)}
    <section aria-label={group.name} class="flex flex-col gap-0.5">
      <h3 class="flex justify-between px-2.5 py-1 text-[13px] font-semibold {group.name === 'Overdue' ? 'text-red-800' : 'text-gray-600'}">
        {group.name}
        <span class="font-normal text-gray-600">{group.tasks.length} <span class="sr-only">tasks</span></span>
      </h3>
      {#each group.tasks as task (task.id)}
        {@const on = selected === taskView(server.id, task.id)}
        <button
          type="button"
          aria-current={on ? 'true' : undefined}
          class="flex flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 {on ? 'bg-blue-100' : 'hover:bg-gray-100'}"
          on:click={() => openTask(server.id, task.id)}
        >
          <span class="break-words font-semibold leading-snug">{task.subject}</span>
          <span class="flex flex-wrap justify-between gap-x-3 text-[13px] text-gray-600">
            <span>{project ? '' : `${task.project.name} · `}#{task.id} · {task.priority.name}</span>
            {#if task.due_date && group.name !== 'Today'}
              <span class={group.name === 'Overdue' ? 'text-red-800' : ''}>{describeDue(task.due_date, $today)}</span>
            {/if}
          </span>
        </button>
      {/each}
    </section>
  {/each}

  {#if !error && !loading && found.length === 0 && other === null}
    <p class="px-2.5 text-gray-600">
      {#if tasks.length > 0}
        No open task matches “{query.trim()}”.
      {:else}
        No open tasks are assigned to you{project ? ` in ${project.name}` : ''}.
      {/if}
    </p>
  {/if}
</div>
