<script lang="ts">
  import { formatTimestamp, type HistoryEntry } from '../lib/task-details';

  /** What was said and changed on a task. */
  export let history: HistoryEntry[];
</script>

{#if history.length === 0}
  <p class="text-sm text-gray-500">Nothing has been said or changed on this task.</p>
{:else}
  <ol class="space-y-4">
    {#each history as entry (entry.id)}
      <li class="border-l-2 border-gray-200 pl-3 text-sm">
        <p class="text-gray-600">
          <span class="font-medium text-gray-900">{entry.author}</span>
          <time datetime={entry.when}>{formatTimestamp(entry.when)}</time>
          {#if entry.isPrivate}<span class="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Private</span>{/if}
        </p>
        {#if entry.changes.length > 0}
          <ul class="mt-1 list-disc pl-5 text-gray-700">
            {#each entry.changes as change}<li>{change}</li>{/each}
          </ul>
        {/if}
        {#if entry.notes}
          <div class="mt-1 whitespace-pre-wrap break-words text-gray-800">{entry.notes}</div>
        {/if}
      </li>
    {/each}
  </ol>
{/if}
