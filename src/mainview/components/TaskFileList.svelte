<script lang="ts">
  import type { RedmineAttachment } from '../../core/redmine/types';
  import type { ServerConnection } from '../lib/store';
  import { attachmentLink, formatBytes, formatTimestamp } from '../lib/task-details';

  /** The files attached to a task. */
  export let server: ServerConnection;
  export let files: RedmineAttachment[];
</script>

<ul class="space-y-1 text-sm">
  {#each files as file (file.id)}
    {@const link = attachmentLink(server.url, file.content_url)}
    <li>
      {#if link}
        <a href={link} target="_blank" rel="noopener noreferrer" class="text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">{file.filename}</a>
      {:else}
        {file.filename}
      {/if}
      <span class="text-xs text-gray-500">{formatBytes(file.filesize)} · {file.author.name} · {formatTimestamp(file.created_on)}</span>
      {#if file.description}<p class="text-xs text-gray-600">{file.description}</p>{/if}
    </li>
  {/each}
</ul>
