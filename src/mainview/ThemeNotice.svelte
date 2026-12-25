<script lang="ts">
  import { tick } from 'svelte';
  import { chooseTheme, themeId } from './lib/theme';
  import { openView } from './lib/views';
  import { THEMES, themeById } from './themes';

  // Tells a user who had the app before it had a choice of themes that there is one. Either answer keeps the theme they
  // have as their choice, which is also what keeps this from being shown again.
  const current = themeById(null);
  const others = THEMES.filter((theme) => theme !== current);

  const keep = () => chooseTheme(current.id);

  async function showLayouts() {
    keep();
    openView('settings');
    await tick();
    const heading = document.getElementById('settings-theme-heading');
    heading?.focus();
    heading?.scrollIntoView?.({ block: 'start' });
  }

  const button = 'rounded border border-blue-300 bg-white px-3 py-1 hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
</script>

{#if $themeId === null && others.length > 0}
  <section aria-label="New layout" class="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-950">
    <p>
      <strong class="font-semibold">You can now choose another layout: {others.map(({ name }) => name).join(' or ')}.</strong>
      Yours stays as it is unless you switch.
    </p>
    <span class="flex gap-2">
      <button type="button" class={button} on:click={showLayouts}>See the layouts</button>
      <button type="button" class={button} on:click={keep}>Keep {current.name}</button>
    </span>
  </section>
{/if}
