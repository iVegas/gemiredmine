<script lang="ts">
  import { tick } from 'svelte';
  import { pluginNotices } from '../lib/plugin-host';
  import { openView } from '../lib/views';

  // What records the user is never hidden: a line on every screen of the main window, for as long as it lasts. A plugin
  // that is on and cannot record says so in the same place. The app draws this, not the plugin.

  async function showDetails() {
    openView('settings');
    await tick();
    const heading = document.getElementById('settings-plugins-heading');
    heading?.focus();
    heading?.scrollIntoView?.({ block: 'start' });
  }
</script>

{#if $pluginNotices.length > 0}
  <section aria-label="Plugins" class="shrink-0 border-b border-gray-200 bg-gray-50 px-4 py-1 text-sm text-gray-800">
    <ul>
      {#each $pluginNotices as { key, manifest, server, status } (key)}
        <li class="flex items-center justify-between gap-3">
          <p role="status" class="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" class="h-2.5 w-2.5 shrink-0 rounded-full {status.state === 'recording' ? 'bg-red-600' : 'border-2 border-amber-600'}"></span>
            <span><strong class="font-semibold">{manifest.name}</strong> · {server.name}: {status.message}</span>
          </p>
          <button
            type="button"
            aria-label="Details of {manifest.name} for {server.name}"
            class="min-h-9 shrink-0 rounded-md px-2 text-blue-900 hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            on:click={showDetails}
          >
            Details
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
