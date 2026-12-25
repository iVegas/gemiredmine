<script lang="ts">
  import ThemeOptions from './ThemeOptions.svelte';
  import { chooseTheme, themeId } from '../lib/theme';
  import { hoursPerDay, isWorkDay, setHoursPerDay } from '../lib/work-day';
  import { THEMES, themeById } from '../themes';

  $: current = themeById($themeId).id;

  function changeHours(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const hours = Number(input.value);
    if (isWorkDay(hours)) setHoursPerDay(hours);
    // What cannot be a working day goes back to what it was.
    else input.value = String($hoursPerDay);
  }
</script>

<!-- With one theme there is nothing to choose. -->
{#if THEMES.length > 1}
  <section aria-labelledby="settings-theme-heading" class="rounded-lg border border-gray-200 bg-white p-4 shadow">
    <h3 id="settings-theme-heading" tabindex="-1" class="scroll-mt-4 focus:outline-none text-lg font-semibold text-gray-900">Layout</h3>
    <p class="mt-1 text-sm text-gray-500">How the app is arranged. Your servers and your work stay the same, and you can switch back at any time.</p>

    <div class="mt-4"><ThemeOptions chosen={current} onChoose={chooseTheme} /></div>

    {#if themeById(current).usesWorkDay}
      <label class="mt-4 flex flex-wrap items-center gap-2 text-sm text-gray-800">
        Hours in a working day
        <input
          type="number"
          min="0.5"
          max="24"
          step="0.25"
          value={$hoursPerDay}
          class="w-20 rounded border border-gray-300 bg-white px-2 py-1.5 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          on:change={changeHours}
        />
        <span class="text-gray-500">What a day is filled up to. Redmine does not say.</span>
      </label>
    {/if}
  </section>
{/if}
