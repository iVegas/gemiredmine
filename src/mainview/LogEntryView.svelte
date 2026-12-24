<script lang="ts">
  import type { ServerConnection } from './lib/store';
  import { formatHours } from './lib/calendar';
  import { createLogEntryScreen } from './lib/log-entry-screen';
  import { formatDueDate } from './lib/todo';
  import { logEntryFacts, serverPage } from './lib/task-details';
  import { openTask } from './lib/views';
  import EditLogEntryForm from './components/EditLogEntryForm.svelte';

  export let server: ServerConnection;
  export let entryId: number;

  const { entry, loading, error, show, reload, editForm } = createLogEntryScreen();
  const { open: editing, saved, saveError } = editForm;

  $: void show(server, entryId);

  // Redmine has no page that shows one entry; its edit page is the one that opens.
  $: redmineLink = serverPage(server.url, `/time_entries/${entryId}/edit`);
  $: facts = $entry ? logEntryFacts($entry) : [];
</script>

<section aria-labelledby="log-{entryId}-heading" aria-busy={$loading} class="mx-auto flex max-w-3xl min-w-0 flex-col gap-5">
  {#if $error}
    <div role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <span>Could not load log entry #{entryId} from {server.name}: {$error}</span>
      <button type="button" class="rounded border border-red-300 bg-white px-3 py-1 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={reload}>
        Try again
      </button>
    </div>
  {:else if !$entry}
    <p role="status" class="text-gray-600">Loading log entry #{entryId}…</p>
  {/if}

  {#if $entry}
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 id="log-{entryId}-heading" class="text-2xl font-bold text-gray-900">
          Log entry <span class="font-mono text-gray-500">#{$entry.id}</span>
        </h2>
        <p class="mt-1 text-sm text-gray-600">
          {formatHours($entry.hours)} on <time datetime={$entry.spent_on}>{formatDueDate($entry.spent_on)}</time>
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        {#if redmineLink}
          <a
            href={redmineLink}
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Open in Redmine
          </a>
        {/if}
        {#if !$editing}
          <button
            type="button"
            class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            on:click={editForm.start}
          >
            Edit
          </button>
        {/if}
        <button
          type="button"
          disabled={$loading}
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          on:click={reload}
        >
          Refresh
        </button>
      </div>
    </header>

    {#if $saved}<p role="status" class="text-sm text-green-700">{$saved}</p>{/if}

    {#if $editing}
      <EditLogEntryForm {server} {entryId} project={$entry.project} form={editForm} />
    {:else if $saveError}
      <p role="alert" class="text-sm text-red-700">{$saveError}</p>
    {/if}

    <section aria-label="Details" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
      <dl class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {#each facts as [label, value] (label)}
          <div class="flex gap-2">
            <dt class="w-24 shrink-0 text-gray-500">{label}</dt>
            <dd class="min-w-0 break-words text-gray-900">{value}</dd>
          </div>
        {/each}
        <div class="flex gap-2">
          <dt class="w-24 shrink-0 text-gray-500">Task</dt>
          <dd class="min-w-0 text-gray-900">
            {#if $entry.issue}
              <button type="button" class="font-mono text-blue-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openTask(server.id, $entry!.issue!.id)}>
                #{$entry.issue.id}
              </button>
            {:else}
              <span class="text-gray-500">Logged on the project, not on a task</span>
            {/if}
          </dd>
        </div>
      </dl>
    </section>

    <section aria-labelledby="log-{entryId}-comments" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
      <h3 id="log-{entryId}-comments" class="mb-2 font-semibold text-gray-900">Comment</h3>
      {#if $entry.comments?.trim()}
        <div class="whitespace-pre-wrap break-words text-sm text-gray-800">{$entry.comments}</div>
      {:else}
        <p class="text-sm text-gray-500">There is no comment.</p>
      {/if}
    </section>
  {/if}
</section>
