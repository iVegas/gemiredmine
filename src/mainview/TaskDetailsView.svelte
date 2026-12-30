<script lang="ts">
  import type { ServerConnection } from './lib/store';
  import { formatHours, sumHours } from './lib/calendar';
  import { historyEntries, isTaskOverdue, serverPage, taskFacts } from './lib/task-details';
  import { createTaskScreen } from './lib/task-screen';
  import { reviewing, timerOf, timers } from './lib/timers';
  import EditTaskForm from './components/EditTaskForm.svelte';
  import LogTimeForm from './components/LogTimeForm.svelte';
  import TaskFileList from './components/TaskFileList.svelte';
  import TaskHistoryList from './components/TaskHistoryList.svelte';
  import TaskLogList from './components/TaskLogList.svelte';
  import TaskRelatedList from './components/TaskRelatedList.svelte';
  import TimerButton from './components/TimerButton.svelte';

  export let server: ServerConnection;
  export let taskId: number;

  const { details, loading, error, logEntries, logsError, show, reload, askAssistant, logForm, editForm } = createTaskScreen();
  const { open: logFormOpen } = logForm;
  const { open: editing, saved: taskSaved, saveError: taskSaveError } = editForm;

  $: void show(server, taskId);

  // The timer of this task: once it is stopped, its time is in the form.
  $: logForm.followTimer(timerOf($timers, { serverId: server.id, taskId }));
  $: if ($reviewing?.serverId === server.id && $reviewing.taskId === taskId) {
    logForm.review();
    $reviewing = null;
  }

  $: issue = $details?.issue ?? null;
  $: overdue = issue !== null && isTaskOverdue(issue);
  $: history = issue ? historyEntries(issue.journals ?? [], $details?.names ?? {}, issue.custom_fields ?? []) : [];
  $: redmineLink = serverPage(server.url, `/issues/${taskId}`);
  $: loggedHours = sumHours($logEntries);
  $: facts = issue ? taskFacts(issue) : [];
</script>

<section aria-labelledby="task-{taskId}-heading" aria-busy={$loading} class="mx-auto flex max-w-4xl min-w-0 flex-col gap-5">
  {#if $error}
    <div role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <span>Could not load task #{taskId} from {server.name}: {$error}</span>
      <button type="button" class="rounded border border-red-300 bg-white px-3 py-1 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={reload}>
        Try again
      </button>
    </div>
  {:else if !issue}
    <p role="status" class="text-gray-600">Loading task #{taskId}…</p>
  {/if}

  {#if issue}
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <h2 id="task-{taskId}-heading" class="break-words text-2xl font-bold text-gray-900">
          <span class="font-mono text-gray-500">#{issue.id}</span> {issue.subject}
        </h2>
        <p class="mt-1 flex flex-wrap gap-2 text-xs font-medium">
          <span class="rounded-full bg-gray-100 px-2.5 py-0.5 text-gray-700">{issue.tracker.name}</span>
          <span class="rounded-full bg-blue-100 px-2.5 py-0.5 text-blue-800">{issue.status.name}</span>
          <span class="rounded-full bg-gray-100 px-2.5 py-0.5 text-gray-700">{issue.priority.name}</span>
          {#if issue.is_private}<span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">Private</span>{/if}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <TimerButton
          serverId={server.id}
          {taskId}
          subject={issue.subject}
          class="rounded-md border border-blue-600 bg-white px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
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
        <!-- The assistant opens beside the task, with the question already about it. -->
        <button
          type="button"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          on:click={askAssistant}
        >
          Ask the assistant
        </button>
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

    {#if $taskSaved}<p role="status" class="text-sm text-green-700">{$taskSaved}</p>{/if}

    {#if $editing}
      <EditTaskForm {taskId} form={editForm} />
    {:else if $taskSaveError}
      <p role="alert" class="text-sm text-red-700">{$taskSaveError}</p>
    {/if}

    <section aria-label="Details" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
      <dl class="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {#each facts as [label, value] (label)}
          <div class="flex gap-2">
            <dt class="w-32 shrink-0 text-gray-500">{label}</dt>
            <dd class="min-w-0 break-words text-gray-900 {label === 'Due date' && overdue ? 'font-medium text-red-700' : ''}">{value}</dd>
          </div>
        {/each}
        <div class="flex items-center gap-2">
          <dt class="w-32 shrink-0 text-gray-500">% Done</dt>
          <dd class="flex min-w-0 flex-1 items-center gap-2 text-gray-900">
            <span
              role="progressbar"
              aria-label="Done"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={issue.done_ratio ?? 0}
              class="block h-2 w-full max-w-[10rem] overflow-hidden rounded bg-gray-200"
            >
              <span class="block h-full bg-blue-600" style="width: {issue.done_ratio ?? 0}%"></span>
            </span>
            {issue.done_ratio ?? 0}%
          </dd>
        </div>
      </dl>
    </section>

    {#if issue.parent || (issue.children ?? []).length > 0 || (issue.relations ?? []).length > 0}
      <section aria-labelledby="task-{taskId}-related" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
        <h3 id="task-{taskId}-related" class="mb-2 font-semibold text-gray-900">Related tasks</h3>
        <TaskRelatedList {server} {issue} />
      </section>
    {/if}

    <section aria-labelledby="task-{taskId}-description" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
      <h3 id="task-{taskId}-description" class="mb-2 font-semibold text-gray-900">Description</h3>
      {#if issue.description?.trim()}
        <!-- Shown as it was typed. Redmine's markup is not rendered, and nothing in it is run. -->
        <div class="whitespace-pre-wrap break-words text-sm text-gray-800">{issue.description}</div>
      {:else}
        <p class="text-sm text-gray-500">There is no description.</p>
      {/if}
    </section>

    {#if (issue.attachments ?? []).length > 0}
      <section aria-labelledby="task-{taskId}-files" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
        <h3 id="task-{taskId}-files" class="mb-2 font-semibold text-gray-900">Files</h3>
        <TaskFileList {server} files={issue.attachments ?? []} />
      </section>
    {/if}

    <section aria-labelledby="task-{taskId}-logged" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="task-{taskId}-logged" class="font-semibold text-gray-900">Time logged</h3>
        <div class="flex flex-wrap items-baseline gap-3">
          {#if $logEntries.length > 0}<span class="text-sm text-gray-500">{formatHours(loggedHours)} in {$logEntries.length} {$logEntries.length === 1 ? 'entry' : 'entries'}</span>{/if}
          {#if !$logFormOpen}
            <button
              type="button"
              disabled={!server.apiToken}
              class="rounded-md border border-gray-300 bg-white px-3 py-1 text-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
              on:click={logForm.start}
            >
              Log time
            </button>
          {/if}
        </div>
      </div>

      {#if $logFormOpen}
        <LogTimeForm {server} {taskId} project={issue.project} form={logForm} />
      {/if}

      <TaskLogList {server} entries={$logEntries} error={$logsError} />
    </section>

    <section aria-labelledby="task-{taskId}-history" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
      <h3 id="task-{taskId}-history" class="mb-2 font-semibold text-gray-900">History</h3>
      <TaskHistoryList {history} />
    </section>
  {/if}
</section>
