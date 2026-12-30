<script lang="ts">
  import { onDestroy } from 'svelte';
  import ThemeChoice from './ThemeChoice.svelte';
  import WelcomeScreen from './WelcomeScreen.svelte';
  import { restoreAgentEndpoint } from './lib/mcp-host';
  import { serversLoadFailed, serversRestored, startPersistence } from './lib/persistence';
  import { startPluginHost } from './lib/plugin-host';
  import { servers } from './lib/store';
  import { themeId } from './lib/theme';
  import { activeView, openView } from './lib/views';
  import { dockFits, openAssistant } from './lib/assistant-dock';
  import { sessionReady, startMainWindow, startViewWindow, viewWindowFromLocation } from './lib/windows';
  import { THEMES, themeById } from './themes';

  // A tab dragged out of the main window opens in a window of its own, which shows only that view.
  const windowView = viewWindowFromLocation();
  onDestroy(windowView ? startViewWindow(windowView) : startMainWindow());
  // The servers of an earlier run are loaded by the main window only; a view window gets them from it.
  onDestroy(windowView ? () => {} : startPersistence());
  // The plugins need those servers, and run in the main window only too.
  let stopPlugins = () => {};
  let hosting = false;
  $: if (!windowView && !hosting && $serversRestored && !$serversLoadFailed) {
    hosting = true;
    stopPlugins = startPluginHost();
  }
  onDestroy(() => stopPlugins());
  // The endpoint for AI agents runs from the main window, and only when the user turned it on in the settings.
  if (!windowView) void restoreAgentEndpoint();

  /**
   * Control+Shift+A brings the assistant up from wherever the user is: the floating chat over the view they are in, or
   * the Assistant tab on the two screens the chat windows stay out of.
   */
  function handleShortcut(event: KeyboardEvent) {
    if (windowView || event.key.toLowerCase() !== 'a' || !event.shiftKey || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (dockFits($activeView)) openAssistant();
    else openView('assistant');
  }
</script>

<svelte:window on:keydown={handleShortcut} />

{#if (windowView && !$sessionReady) || (!windowView && !$serversRestored)}
  <p role="status" class="p-6 text-gray-600">Loading…</p>
{:else if !windowView && $servers.length === 0}
  <!-- Servers that could not be loaded are those of a user who has the app already, so this is not a first start. -->
  {#if $themeId === null && THEMES.length > 1 && !$serversLoadFailed}
    <ThemeChoice />
  {:else}
    <WelcomeScreen />
  {/if}
{:else}
  <svelte:component this={themeById($themeId).layout} {windowView} />
{/if}
