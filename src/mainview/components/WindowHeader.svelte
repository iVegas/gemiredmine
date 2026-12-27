<script lang="ts">
  import { activeView, closeView, openViews, viewLabels, viewTitle } from '../lib/views';
  import { attachToMainWindow } from '../lib/windows';

  // The top of a window that shows one view, so it has nothing to navigate to. It can be dragged by its empty part.
  const button = 'min-h-9 rounded-lg border border-gray-400 bg-white px-3 text-sm hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
</script>

<header class="flex items-center justify-between gap-4 border-b border-gray-200 bg-gray-100 px-4 py-2" data-tauri-drag-region="">
  <p class="min-w-0 truncate font-semibold" data-tauri-drag-region="">{viewTitle($activeView, $viewLabels)}</p>
  <div class="flex shrink-0 gap-2">
    {#if $openViews.length > 1}
      <button type="button" class={button} on:click={() => closeView($activeView)}>Back</button>
    {/if}
    <button type="button" title="Puts this view back in the main window" class={button} on:click={attachToMainWindow}>Move to main window</button>
  </div>
</header>
