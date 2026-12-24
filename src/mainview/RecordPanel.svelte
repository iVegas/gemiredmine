<script lang="ts">
  import LogEntryView from './LogEntryView.svelte';
  import SignInGate from './SignInGate.svelte';
  import TaskDetailsView from './TaskDetailsView.svelte';
  import { serversById } from './lib/store';
  import { parseDetailView, type DetailViewId } from './lib/views';

  /** The tab: a task or a log entry of one server. */
  export let view: DetailViewId;
  /** Whether this is the tab on show. */
  export let active: boolean;
  /** How the theme shows a task. */
  export let taskView: typeof TaskDetailsView = TaskDetailsView;

  $: target = parseDetailView(view);
  $: server = target ? $serversById.get(target.serverId) : undefined;
</script>

{#if !target || !server}
  <p class="text-gray-600">The server of this tab is not in the list any more. Close the tab.</p>
{:else}
  <SignInGate {server} {active}>
    {#if target.kind === 'task'}
      <svelte:component this={taskView} {server} taskId={target.id} />
    {:else}
      <LogEntryView {server} entryId={target.id} />
    {/if}
  </SignInGate>
{/if}
