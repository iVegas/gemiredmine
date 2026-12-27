<script lang="ts">
  import { unreadOutside } from '../lib/assistant-dock';
  import { openView } from '../lib/views';
  import type { Place } from '../lib/places';

  // The navigation on a phone, in reach of the thumb.

  /** Where the user can go in this theme */
  export let places: readonly Place[];
  /** The place the user is in */
  export let current: string;
</script>

<nav aria-label="Main" class="flex shrink-0 border-t border-gray-200 bg-gray-100 text-gray-700">
  {#each places as { view, title, icon } (view)}
    <button
      type="button"
      aria-current={current === view ? 'page' : undefined}
      class="relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 {current === view ? 'font-semibold text-blue-700' : ''}"
      on:click={() => openView(view)}
    >
      <span class="rounded-full px-3 py-0.5 {current === view ? 'bg-blue-100' : ''}">
        <svg aria-hidden="true" viewBox="0 0 24 24" class="h-5 w-5 fill-none stroke-current" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={icon} /></svg>
      </span>
      {title}
      {#if view === 'assistant' && $unreadOutside > 0}
        <span class="absolute right-1/4 top-1 min-w-4 rounded-full bg-red-600 px-1 text-[10px] font-semibold leading-4 text-white">{$unreadOutside} <span class="sr-only">new answers</span></span>
      {/if}
    </button>
  {/each}
</nav>
