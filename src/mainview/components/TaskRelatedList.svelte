<script lang="ts">
  import type { RedmineIssueDetails } from '../../core/redmine/types';
  import type { ServerConnection } from '../lib/store';
  import { describeRelation } from '../lib/task-details';
  import { openTask } from '../lib/views';

  /** The parent, the subtasks and the relations of a task. */
  export let server: ServerConnection;
  export let issue: RedmineIssueDetails;
</script>

<ul class="space-y-1 text-sm">
  {#if issue.parent}
    <li>
      <span class="text-gray-500">Parent task</span>
      <button type="button" class="font-mono text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(server.id, issue.parent!.id)}>#{issue.parent.id}</button>
    </li>
  {/if}
  {#each issue.children ?? [] as child (child.id)}
    <li>
      <span class="text-gray-500">Subtask</span>
      <button type="button" class="text-left text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(server.id, child.id)}>
        <span class="font-mono">#{child.id}</span> {child.subject}
      </button>
      <span class="text-xs text-gray-500">{child.tracker.name}</span>
    </li>
  {/each}
  {#each issue.relations ?? [] as relation (relation.id)}
    {@const related = describeRelation(relation, issue.id)}
    <li>
      <span class="text-gray-500">{related.label}</span>
      <button type="button" class="font-mono text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(server.id, related.otherId)}>#{related.otherId}</button>
    </li>
  {/each}
</ul>
