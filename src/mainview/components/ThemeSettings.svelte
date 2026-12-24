<script lang="ts">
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
    <h3 id="settings-theme-heading" class="text-lg font-semibold text-gray-900">Layout</h3>
    <p class="mt-1 text-sm text-gray-500">How the app is arranged. Your servers and your work stay the same, and you can switch back at any time.</p>

    <fieldset class="mt-4 grid gap-3 sm:grid-cols-2">
      <legend class="sr-only">Layout</legend>
      {#each THEMES as theme (theme.id)}
        <label class="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm focus-within:ring-2 focus-within:ring-blue-500 {current === theme.id ? 'border-blue-600 bg-blue-50' : 'border-gray-300 hover:bg-gray-50'}">
          <input type="radio" name="theme" value={theme.id} checked={current === theme.id} class="mt-0.5 h-4 w-4 accent-blue-600" on:change={() => chooseTheme(theme.id)} />
          <span>
            <span class="font-medium text-gray-900">{theme.name}</span>
            {#if theme.preview}<span class="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Preview</span>{/if}
            <span class="mt-0.5 block text-gray-600">{theme.description}</span>
          </span>
        </label>
      {/each}
    </fieldset>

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
