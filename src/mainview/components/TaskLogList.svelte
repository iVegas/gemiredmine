<script lang="ts">
  import type { RedmineTimeEntry } from '../../core/redmine/types';
  import type { ServerConnection } from '../lib/store';
  import { formatHours } from '../lib/calendar';
  import { formatDueDate } from '../lib/todo';
  import { openLogEntry } from '../lib/views';

  /** The time logged on a task, by anyone the user may see. */
  export let server: ServerConnection;
  export let entries: RedmineTimeEntry[];
  /** Why the entries cannot be shown, or an empty string. */
  export let error = '';
</script>

{#if error}
  <p class="text-sm text-gray-600">The time logged on this task cannot be shown: {error}</p>
{:else if entries.length === 0}
  <p class="text-sm text-gray-500">No time has been logged on this task.</p>
{:else}
  <ul class="divide-y divide-gray-100 text-sm">
    {#each entries as entry (entry.id)}
      <li>
        <button
          type="button"
          class="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5 text-left hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          on:click={() => openLogEntry(server.id, entry.id)}
        >
          <time datetime={entry.spent_on} class="w-28 shrink-0 text-gray-700">{formatDueDate(entry.spent_on)}</time>
          <span class="w-14 shrink-0 font-medium text-gray-900">{formatHours(entry.hours)}</span>
          <span class="text-gray-600">{entry.user.name} · {entry.activity.name}</span>
          {#if entry.comments}<span class="min-w-0 basis-full truncate text-gray-500 sm:basis-auto">{entry.comments}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
{/if}
