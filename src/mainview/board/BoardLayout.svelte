<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import ApprovalNotice from '../ApprovalNotice.svelte';
  import ProjectSelector from '../ProjectSelector.svelte';
  import RecordPanel from '../RecordPanel.svelte';
  import SignInGate from '../SignInGate.svelte';
  import StorageNotice from '../StorageNotice.svelte';
  import UserMenu from '../UserMenu.svelte';
  import AssistantDock from '../components/AssistantDock.svelte';
  import BottomBar from '../components/BottomBar.svelte';
  import SharedView from '../components/SharedView.svelte';
  import TaskPane from '../components/TaskPane.svelte';
  import PluginNotices from '../components/PluginNotices.svelte';
  import TimerBar from '../components/TimerBar.svelte';
  import WindowHeader from '../components/WindowHeader.svelte';
  import { dockFits, unreadOutside } from '../lib/assistant-dock';
  import { credentialProblem } from '../lib/credentials';
  import { media } from '../lib/media';
  import { storageProblem } from '../lib/persistence';
  import { followRecords } from '../lib/record-trail';
  import { activeProject, activeServer } from '../lib/store';
  import { activeView, isDetailView, openView, openViews, type ViewId } from '../lib/views';
  import { buildInfo } from '../../shared/build-info.generated';
  import BoardScreen from './BoardScreen.svelte';
  import { PLACES, placeTitle } from './navigation';
  import './board.css';

  // The Board theme: the places in a row at the top, the board over the whole width, and an open task beside it. It has no
  // tabs. The views are the same ones the other themes have (lib/views.ts); the board stands for the dashboard and the
  // to-do list.
  //
  //   from 960 pixels   the place the user is in | the open task
  //   from 768 pixels   one of the two
  //   less, a phone     one of the two, one column of the board at a time, and the places along the bottom

  /** The view this window is dedicated to, or null in the main window. */
  export let windowView: ViewId | null = null;

  const hasTopBar = media('(min-width: 768px)');
  const sideBySide = media('(min-width: 960px)');

  /** How many tasks and log entries stay in the page, with what was typed in them, when the user opens another. */
  const KEPT_RECORDS = 8;
  // A view window keeps every record it shows: the way back to them is its own.
  const { origin, stop } = followRecords(windowView ? Infinity : KEPT_RECORDS);
  onDestroy(stop);

  let recordPane: HTMLElement;

  const isBoard = (view: ViewId) => view === 'dashboard' || view === 'todo';

  $: records = $openViews.filter(isDetailView);
  $: shownRecord = isDetailView($activeView) ? $activeView : null;
  // A task opened from the calendar stands beside the calendar, not beside the board.
  $: place = shownRecord ? $origin : $activeView;
  $: showPlace = !shownRecord || ($sideBySide && !windowView);
  $: hasBoard = !windowView || isBoard(windowView);
  $: others = $openViews.filter((view) => !isDetailView(view) && !isBoard(view));
  $: if (shownRecord) void focusRecord();

  /** Where the task takes the place of the board, the keyboard and a screen reader follow it. */
  async function focusRecord() {
    if ($sideBySide || windowView) return;
    await tick();
    recordPane?.scrollTo?.(0, 0);
    recordPane?.focus();
  }
</script>

<div class="theme-board flex h-screen w-full flex-col overflow-hidden bg-white font-sans text-gray-900">
  <h1 class="sr-only">{buildInfo.productName}</h1>

  {#if windowView}
    <WindowHeader />
    <TimerBar />
  {:else}
    <header class="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-3 py-1.5">
      {#if $hasTopBar}
        <nav aria-label="Main" class="flex gap-1 text-[15px]">
          {#each PLACES as { view, title } (view)}
            {@const on = view === place || (view === 'dashboard' && isBoard(place))}
            <button
              type="button"
              aria-current={on ? 'page' : undefined}
              class="flex min-h-10 items-center gap-1.5 rounded-lg px-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 {on ? 'bg-blue-100 font-semibold text-blue-800' : 'hover:bg-gray-200'}"
              on:click={() => openView(view)}
            >
              {title}
              {#if view === 'assistant' && $unreadOutside > 0}
                <span class="rounded-full bg-blue-600 px-1.5 text-xs font-semibold leading-5 text-white">{$unreadOutside} <span class="sr-only">new answers</span></span>
              {/if}
            </button>
          {/each}
        </nav>
      {/if}
      <ProjectSelector />
      <div class={$hasTopBar ? '' : 'ml-auto'}><UserMenu /></div>
    </header>

    <TimerBar />

    <!-- Whatever goes wrong with keeping the servers or the sign-ins is told everywhere, where the user is working. -->
    {#if $storageProblem || $credentialProblem}
      <div class="space-y-2 border-b border-gray-200 px-4 py-2"><StorageNotice /></div>
    {/if}
    <PluginNotices />
    <ApprovalNotice />
    <!-- The chats float over the page. The way to the assistant is in the navigation, so there is no button over the page. -->
    {#if dockFits($activeView)}<AssistantDock button={false} />{/if}
  {/if}

  <main class="flex min-h-0 flex-1">
    <div hidden={!showPlace} class="min-w-0 flex-1">
      {#if hasBoard}
        <div hidden={!isBoard(place)} class="h-full overflow-y-auto">
          <SignInGate server={$activeServer} active={showPlace && isBoard(place)}>
            {#if $activeServer}
              <BoardScreen server={$activeServer} project={$activeProject} selected={shownRecord} />
            {/if}
          </SignInGate>
        </div>
      {/if}
      {#each others as view (view)}
        <div hidden={view !== place} class="h-full overflow-y-auto px-4 py-5 md:px-7">
          <SharedView {view} active={showPlace && view === place} />
        </div>
      {/each}
    </div>

    <section
      bind:this={recordPane}
      tabindex="-1"
      aria-label="Open task"
      hidden={!shownRecord}
      class="min-w-0 overflow-y-auto px-4 pb-5 pt-3 focus:outline-none md:px-6 {showPlace ? 'w-[27rem] shrink-0 border-l border-gray-300 xl:w-[36rem]' : 'flex-1'}"
    >
      {#if !windowView}
        <button type="button" class="-ml-2 mb-1 min-h-10 rounded-lg px-2 font-semibold text-blue-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" on:click={() => openView($origin)}>
          {showPlace ? 'Close' : `‹ ${placeTitle($origin)}`}
        </button>
      {/if}
      <!-- Open tasks stay in the page, so what was typed in one is there when the user comes back to it. -->
      {#each records as view (view)}
        <div hidden={view !== shownRecord}>
          <RecordPanel {view} active={view === shownRecord} taskView={TaskPane} />
        </div>
      {/each}
    </section>
  </main>

  {#if !windowView && !$hasTopBar}<BottomBar places={PLACES} current={isBoard(place) ? 'dashboard' : place} />{/if}
</div>
