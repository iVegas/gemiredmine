<script lang="ts">
  import EditTaskForm from './EditTaskForm.svelte';
  import TaskFileList from './TaskFileList.svelte';
  import TaskHistoryList from './TaskHistoryList.svelte';
  import TaskLogList from './TaskLogList.svelte';
  import TaskRelatedList from './TaskRelatedList.svelte';
  import { formatClock } from '../lib/calendar';
  import { redmineChanges } from '../lib/data-changes';
  import type { ServerConnection } from '../lib/store';
  import { historyEntries, isTaskOverdue, serverPage, taskFacts } from '../lib/task-details';
  import { createTaskScreen } from '../lib/task-screen';
  import { reviewing, timerOf, timers } from '../lib/timers';
  import { today } from '../lib/today';
  import { describeDue, formatDueDate } from '../lib/todo';
  import { activeView, taskView } from '../lib/views';
  import LogTimeBox from './LogTimeBox.svelte';
  import TimerButton from './TimerButton.svelte';

  export let server: ServerConnection;
  export let taskId: number;

  const { details, loading, error, logEntries, logsError, show, reload, askAssistant, logForm, editForm } = createTaskScreen();
  const { saving: logging } = logForm;
  const { open: editing, options, saved, saveError, saving } = editForm;

  $: start(server, taskId);

  function start(nextServer: ServerConnection, nextTaskId: number) {
    void show(nextServer, nextTaskId);
    void logForm.start();
    void editForm.loadOptions();
  }

  // The timer of this task: once it is stopped, its time is in the form.
  $: logForm.followTimer(timerOf($timers, { serverId: server.id, taskId }));
  $: if ($reviewing?.serverId === server.id && $reviewing.taskId === taskId) {
    logForm.review();
    $reviewing = null;
  }

  // Tasks stay in the page while the user is elsewhere. One that may have changed meanwhile loads again when it is back
  // on show. What this task saves itself, it loads itself.
  let knownChanges = $redmineChanges;
  $: if ($logging || $saving) knownChanges = $redmineChanges;
  $: onShow = $activeView === 'todo' || $activeView === taskView(server.id, taskId);
  $: if (onShow && $redmineChanges !== knownChanges && !$logging && !$saving) {
    knownChanges = $redmineChanges;
    void reload();
  }

  $: issue = $details?.issue ?? null;
  $: overdue = issue !== null && isTaskOverdue(issue);
  $: history = issue ? historyEntries(issue.journals ?? [], $details?.names ?? {}, issue.custom_fields ?? []) : [];
  $: redmineLink = serverPage(server.url, `/issues/${taskId}`);
  // The rest is in the heading, or can be changed right under it.
  const SHOWN_ABOVE = new Set(['Project', 'Tracker', 'Status', 'Priority', 'Due date', 'Spent time', 'Estimated time']);
  $: facts = issue ? taskFacts(issue).filter(([label]) => !SHOWN_ABOVE.has(label)) : [];
  $: related = Boolean(issue?.parent) || (issue?.children ?? []).length > 0 || (issue?.relations ?? []).length > 0;

  // The current value is offered too, before the list has loaded and when it is no longer on the list.
  $: choices = {
    status: withCurrent($options?.statuses, issue?.status),
    priority: withCurrent($options?.priorities, issue?.priority),
  };

  function withCurrent(list: Array<{ id: number; name: string }> = [], current?: { id: number; name: string }) {
    return !current || list.some(({ id }) => id === current.id) ? list : [current, ...list];
  }

  async function change(field: 'status' | 'priority', event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    await editForm.change(field, Number(select.value));
    // After a refusal the control goes back to what the task still has.
    if (issue) select.value = String(issue[field].id);
  }

  const action = 'min-h-9 rounded-lg px-2.5 text-sm font-semibold text-blue-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
  const pill = 'flex min-h-10 items-center gap-1.5 rounded-lg border border-gray-400 bg-white pl-3 text-[15px]';
</script>

<article aria-labelledby="task-{taskId}-heading" aria-busy={$loading} class="mx-auto flex max-w-3xl min-w-0 flex-col gap-6 text-gray-900">
  {#if $error}
    <div role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
      <span>Could not load task #{taskId} from {server.name}: {$error}</span>
      <button type="button" class="rounded-lg border border-red-300 bg-white px-3 py-1 hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={reload}>Try again</button>
    </div>
  {:else if !issue}
    <p role="status" class="text-gray-600">Loading task #{taskId}…</p>
  {/if}

  {#if issue}
    <header class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p class="text-sm text-gray-600">
          {issue.project.name} · {issue.tracker.name} #{issue.id}
          {#if issue.is_private}<span class="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Private</span>{/if}
        </p>
        <div class="-mx-2.5 flex flex-wrap">
          {#if redmineLink}
            <a href={redmineLink} target="_blank" rel="noopener noreferrer" class="{action} flex items-center">Open in Redmine</a>
          {/if}
          <button type="button" class={action} on:click={askAssistant}>Ask the assistant</button>
          {#if !$editing}<button type="button" class={action} on:click={editForm.start}>Edit</button>{/if}
        </div>
      </div>

      <h2 id="task-{taskId}-heading" class="max-w-[32ch] break-words text-[26px] font-bold leading-tight tracking-tight">{issue.subject}</h2>

      <div class="flex flex-wrap gap-2">
        {#each ['status', 'priority'] as const as field (field)}
          <label class="{pill} relative focus-within:ring-2 focus-within:ring-blue-500">
            <span class="text-gray-600">{field === 'status' ? 'Status' : 'Priority'}</span>
            <select
              disabled={$saving}
              value={String(issue[field].id)}
              class="min-h-9 max-w-48 cursor-pointer appearance-none truncate rounded-lg bg-transparent pr-8 font-semibold focus:outline-none disabled:opacity-60"
              on:change={(event) => change(field, event)}
            >
              {#each choices[field] as choice (choice.id)}<option value={String(choice.id)}>{choice.name}</option>{/each}
            </select>
            <!-- The frame is the label's; WebKitGTK would draw another one around the control with its own arrow. -->
            <svg class="pointer-events-none absolute right-3 h-3 w-3 text-gray-600" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
          </label>
        {/each}
        <button type="button" title="Change the due date" class="{pill} pr-3 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={editForm.start}>
          <span class="text-gray-600">Due</span>
          <strong class="font-semibold {overdue ? 'text-red-800' : ''}">
            {#if !issue.due_date}
              no date
            {:else if overdue}
              {formatDueDate(issue.due_date)}, {describeDue(issue.due_date, $today)}
            {:else}
              {describeDue(issue.due_date, $today)}
            {/if}
          </strong>
        </button>
        <TimerButton
          serverId={server.id}
          {taskId}
          subject={issue.subject}
          class="min-h-10 rounded-lg border border-blue-600 bg-white px-3 text-[15px] text-blue-700 hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        />
      </div>

      {#if $saveError && !$editing}<p role="alert" class="text-sm text-red-800">{$saveError}</p>{/if}
      <p role="status" class="text-sm text-blue-700 empty:hidden">{$saved}</p>
    </header>

    {#if $editing}<EditTaskForm {taskId} form={editForm} />{/if}

    <LogTimeBox
      {taskId}
      form={logForm}
      spent="{formatClock(issue.spent_hours ?? 0)}{issue.estimated_hours ? ` of ${formatClock(issue.estimated_hours)}` : ''} spent"
    />

    <section aria-labelledby="task-{taskId}-description" class="flex flex-col gap-2">
      <h3 id="task-{taskId}-description" class="font-semibold">Description</h3>
      {#if issue.description?.trim()}
        <!-- Shown as it was typed. Redmine's markup is not rendered, and nothing in it is run. -->
        <div class="max-w-[72ch] whitespace-pre-wrap break-words leading-relaxed">{issue.description}</div>
      {:else}
        <p class="text-gray-600">There is no description.</p>
      {/if}
    </section>

    {#if related}
      <section aria-labelledby="task-{taskId}-related" class="flex flex-col gap-2">
        <h3 id="task-{taskId}-related" class="font-semibold">Related tasks</h3>
        <TaskRelatedList {server} {issue} />
      </section>
    {/if}

    {#if (issue.attachments ?? []).length > 0}
      <section aria-labelledby="task-{taskId}-files" class="flex flex-col gap-2">
        <h3 id="task-{taskId}-files" class="font-semibold">Files</h3>
        <TaskFileList {server} files={issue.attachments ?? []} />
      </section>
    {/if}

    <section aria-labelledby="task-{taskId}-history" class="flex flex-col gap-2">
      <h3 id="task-{taskId}-history" class="font-semibold">History</h3>
      <TaskHistoryList {history} />
    </section>

    <section aria-labelledby="task-{taskId}-logged" class="flex flex-col gap-2">
      <h3 id="task-{taskId}-logged" class="font-semibold">Time logged</h3>
      <TaskLogList {server} entries={$logEntries} error={$logsError} />
    </section>

    <section aria-labelledby="task-{taskId}-facts" class="flex flex-col gap-2">
      <h3 id="task-{taskId}-facts" class="font-semibold">More about this task</h3>
      <dl class="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        {#each [...facts, ['Done', `${issue.done_ratio ?? 0}%`]] as [label, value]}
          <div class="flex gap-2">
            <dt class="w-28 shrink-0 text-gray-600">{label}</dt>
            <dd class="min-w-0 break-words">{value}</dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}
</article>
