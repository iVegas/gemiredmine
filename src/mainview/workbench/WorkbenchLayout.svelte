<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import AboutView from '../AboutView.svelte';
  import ApprovalNotice from '../ApprovalNotice.svelte';
  import AssistantView from '../AssistantView.svelte';
  import CalendarView from '../CalendarView.svelte';
  import ProjectSelector from '../ProjectSelector.svelte';
  import RecordPanel from '../RecordPanel.svelte';
  import SettingsView from '../SettingsView.svelte';
  import SignInGate from '../SignInGate.svelte';
  import StorageNotice from '../StorageNotice.svelte';
  import UserMenu from '../UserMenu.svelte';
  import AssistantDock from '../components/AssistantDock.svelte';
  import { dockFits } from '../lib/assistant-dock';
  import { sumHours } from '../lib/calendar';
  import { credentialProblem } from '../lib/credentials';
  import { redmineChanges, taskChanges } from '../lib/data-changes';
  import { media } from '../lib/media';
  import { storageProblem } from '../lib/persistence';
  import { createDayLog, createMyTasks } from '../lib/screen-data';
  import { activeProject, activeServer } from '../lib/store';
  import { today } from '../lib/today';
  import {
    activeView,
    closeView,
    isDetailView,
    openViews,
    parseDetailView,
    viewLabels,
    viewTitle,
    openView,
    type DetailViewId,
    type ViewId,
  } from '../lib/views';
  import { attachToMainWindow } from '../lib/windows';
  import { buildInfo } from '../../shared/build-info.generated';
  import BottomBar from './BottomBar.svelte';
  import DayScreen from './DayScreen.svelte';
  import Sidebar from './Sidebar.svelte';
  import TaskList from './TaskList.svelte';
  import TaskPane from './TaskPane.svelte';
  import { placeTitle } from './navigation';
  import './workbench.css';

  // The Workbench theme: the places on the left, and the task list beside the open task. It has no tabs. The views are
  // the same ones the other themes have (lib/views.ts), so a user who switches finds what they had open.
  //
  //   from 960 pixels   places | list | task
  //   from 768 pixels   places | list or task
  //   less, a phone     list or task, with the places along the bottom

  /** The view this window is dedicated to, or null in the main window. */
  export let windowView: ViewId | null = null;

  const hasSidebar = media('(min-width: 768px)');
  const sideBySide = media('(min-width: 960px)');

  /** How many tasks and log entries stay in the page, with what was typed in them, when the user opens another. */
  const KEPT_RECORDS = 8;

  const { data: tasks, loading: tasksLoading, error: tasksError, load: loadTasks } = createMyTasks();
  const { data: todayEntries, error: todayError, loading: todayLoading, load: loadToday } = createDayLog();

  $: reloadTasks = () => ($activeServer ? loadTasks($activeServer, $activeProject?.id) : Promise.resolve());
  // Read again after a write in this window: the tasks when a task was changed, the time of today after any.
  $: if (!windowView) void $taskChanges, reloadTasks();
  $: if (!windowView && $activeServer) void $redmineChanges, loadToday($activeServer, $today);
  $: signedIn = Boolean($activeServer?.apiToken);

  /** The last place the user was in, which is where they go back to from a task. */
  let origin: ViewId = 'dashboard';
  /** The tasks and log entries the user looked at, the latest last. */
  let looked: DetailViewId[] = [];
  let recordPane: HTMLElement;

  onDestroy(
    activeView.subscribe((view) => {
      if (!isDetailView(view)) {
        origin = view;
        return;
      }
      looked = [...looked.filter((other) => other !== view), view];
      if (looked.length > KEPT_RECORDS && !windowView) {
        const [oldest, ...rest] = looked;
        looked = rest;
        closeView(oldest);
      }
      void focusRecord();
    })
  );

  /** Where the task takes the place of the list, the keyboard and a screen reader follow it. */
  async function focusRecord() {
    if ($sideBySide || windowView) return;
    await tick();
    recordPane?.scrollTo?.(0, 0);
    recordPane?.focus();
  }

  $: records = $openViews.filter(isDetailView);
  $: inWork = $activeView === 'todo' || isDetailView($activeView);
  $: place = inWork ? 'todo' : $activeView;
  // "My work" shows the list, and beside it the task that was open last.
  $: lastRecord = looked.filter((view) => records.includes(view) && parseDetailView(view)?.serverId === $activeServer?.id).at(-1) ?? null;
  $: shownRecord = isDetailView($activeView) ? $activeView : $activeView === 'todo' && $sideBySide ? lastRecord : null;
  $: showList = $sideBySide || $activeView === 'todo';
  $: visited = (view: ViewId) => $openViews.includes(view);
</script>

<div class="theme-workbench flex h-screen w-full flex-col overflow-hidden bg-white font-sans text-gray-900">
  <h1 class="sr-only">{buildInfo.productName}</h1>

  {#if windowView}
    <!-- A view window shows one view, so it has nothing to navigate to. It can be dragged by the empty part of its header. -->
    <header class="flex items-center justify-between gap-4 border-b border-gray-200 bg-gray-100 px-4 py-2" data-tauri-drag-region="">
      <p class="min-w-0 truncate font-semibold" data-tauri-drag-region="">{viewTitle($activeView, $viewLabels)}</p>
      <div class="flex shrink-0 gap-2">
        {#if $openViews.length > 1}
          <button type="button" class="min-h-9 rounded-lg border border-gray-400 bg-white px-3 text-sm hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => closeView($activeView)}>Back</button>
        {/if}
        <button type="button" title="Puts this view back in the main window" class="min-h-9 rounded-lg border border-gray-400 bg-white px-3 text-sm hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={attachToMainWindow}>
          Move to main window
        </button>
      </div>
    </header>
  {:else if !$hasSidebar}
    <header class="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-100 px-3 py-1.5">
      <ProjectSelector />
      <div class="ml-auto"><UserMenu /></div>
    </header>
  {/if}

  <!-- Whatever goes wrong with keeping the servers or the sign-ins is told everywhere, where the user is working. -->
  {#if !windowView && ($storageProblem || $credentialProblem)}
    <div class="space-y-2 border-b border-gray-200 px-4 py-2"><StorageNotice /></div>
  {/if}
  {#if !windowView}
    <ApprovalNotice />
  {/if}
  <!-- The chats float over the page. The way to the assistant is in the navigation, so there is no button over the page. -->
  {#if !windowView && dockFits($activeView)}
    <AssistantDock button={false} />
  {/if}

  <div class="flex min-h-0 flex-1">
    {#if !windowView && $hasSidebar}
      <Sidebar
        current={place}
        taskCount={signedIn && !$tasksError && !($tasksLoading && $tasks.length === 0) ? $tasks.length : null}
        hoursToday={signedIn && !$todayError && !($todayLoading && $todayEntries.length === 0) ? sumHours($todayEntries) : null}
      />
    {/if}

    <main class="flex min-w-0 flex-1">
      {#if visited('dashboard') && !windowView}
        <div hidden={$activeView !== 'dashboard'} class="min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-7">
          <SignInGate server={$activeServer} active={$activeView === 'dashboard'}>
            {#if $activeServer}
              <DayScreen server={$activeServer} project={$activeProject} tasks={$tasks} tasksLoading={$tasksLoading} />
            {/if}
          </SignInGate>
        </div>
      {/if}

      {#if visited('todo') || records.length > 0}
        <div hidden={!inWork} class="flex min-w-0 flex-1">
          {#if !windowView || windowView === 'todo'}
            <section aria-label="My tasks" hidden={!showList} class="min-w-0 overflow-y-auto {$sideBySide && !windowView ? 'w-80 shrink-0 border-r border-gray-200' : 'flex-1'}">
              <SignInGate server={$activeServer} active={inWork && showList && !isDetailView($activeView)}>
                {#if $activeServer}
                  <TaskList
                    server={$activeServer}
                    project={$activeProject}
                    tasks={$tasks}
                    loading={$tasksLoading}
                    error={$tasksError}
                    reload={reloadTasks}
                    selected={shownRecord}
                  />
                {/if}
              </SignInGate>
            </section>
          {/if}
          <section
            bind:this={recordPane}
            tabindex="-1"
            aria-label="Open task"
            hidden={!$sideBySide && !shownRecord}
            class="min-w-0 flex-1 overflow-y-auto px-4 py-5 focus:outline-none md:px-7"
          >
            {#if !$sideBySide && !windowView}
              <button type="button" class="-ml-2 mb-1 min-h-10 rounded-lg px-2 font-semibold text-blue-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openView(origin)}>
                ‹ {placeTitle(origin)}
              </button>
            {/if}
            <!-- Open tasks stay in the page, so what was typed in one is there when the user comes back to it. -->
            {#each records as view (view)}
              <div hidden={view !== shownRecord}>
                <RecordPanel {view} active={view === shownRecord} taskView={TaskPane} />
              </div>
            {/each}
            {#if !shownRecord && signedIn}
              <p class="pt-10 text-center text-gray-600">Choose a task to see it here.</p>
            {/if}
          </section>
        </div>
      {/if}

      {#each $openViews.filter((view) => !isDetailView(view) && view !== 'dashboard' && view !== 'todo') as view (view)}
        <div hidden={view !== $activeView} class="min-w-0 flex-1 overflow-y-auto px-4 py-5 md:px-7">
          {#if view === 'calendar'}
            <SignInGate server={$activeServer} active={view === $activeView}>
              {#if $activeServer}<CalendarView server={$activeServer} project={$activeProject} />{/if}
            </SignInGate>
          {:else if view === 'assistant'}
            <AssistantView />
          {:else if view === 'settings'}
            <SettingsView />
          {:else if view === 'about'}
            <AboutView onClose={() => closeView('about')} />
          {/if}
        </div>
      {/each}
    </main>
  </div>

  {#if !windowView && !$hasSidebar}<BottomBar current={place} />{/if}
</div>
