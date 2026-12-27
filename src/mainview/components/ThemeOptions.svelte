<script lang="ts">
  import { THEMES } from '../themes';

  // The themes to choose from, with a picture of each. The first start and Settings both show them.

  /** The id of the chosen theme */
  export let chosen: string;
  export let onChoose: (id: string) => void;
</script>

<fieldset class="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
  <legend class="sr-only">Layout</legend>
  {#each THEMES as theme (theme.id)}
    <label class="cursor-pointer overflow-hidden rounded-lg border bg-white text-sm focus-within:ring-2 focus-within:ring-blue-500 {chosen === theme.id ? 'border-blue-600' : 'border-gray-300 hover:border-gray-400'}">
      <span class="block border-b border-gray-200"><svelte:component this={theme.picture} /></span>
      <span class="flex h-full items-start gap-3 p-3 {chosen === theme.id ? 'bg-blue-50' : ''}">
        <input type="radio" name="theme" value={theme.id} checked={chosen === theme.id} class="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" on:change={() => onChoose(theme.id)} />
        <span>
          <span class="font-medium text-gray-900">{theme.name}</span>
          {#if theme.preview}<span class="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Preview</span>{/if}
          <span class="mt-0.5 block text-gray-600">{theme.description}</span>
        </span>
      </span>
    </label>
  {/each}
</fieldset>
{#if THEMES.some((theme) => theme.preview)}
  <p class="mt-2 text-sm text-gray-500">A preview is still being tried, so it can change or go away.</p>
{/if}
