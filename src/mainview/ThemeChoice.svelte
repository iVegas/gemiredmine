<script lang="ts">
  import { tick } from 'svelte';
  import ThemeOptions from './components/ThemeOptions.svelte';
  import { chooseTheme } from './lib/theme';
  import { themeById } from './themes';

  // The first question of a first start, before the server is added. Plain is chosen until the user says otherwise.
  let chosen = themeById(null).id;

  async function proceed() {
    chooseTheme(chosen);
    // The button is gone with this screen, so a keyboard or a screen reader goes on at the top of the next one.
    await tick();
    document.querySelector('h1')?.focus();
  }
</script>

<form class="min-h-screen w-full bg-gray-50 px-4 py-12 font-sans" on:submit|preventDefault={proceed}>
  <header class="mx-auto max-w-xl text-center">
    <h1 class="text-3xl font-bold text-gray-900">Choose a layout</h1>
    <p class="mt-3 text-gray-600">
      Gemiredmine can be arranged in different ways. Your work is the same in each of them, and you can switch at any time in
      Settings.
    </p>
  </header>

  <div class="mx-auto mt-8 max-w-2xl">
    <ThemeOptions {chosen} onChoose={(id) => (chosen = id)} />
    <button
      type="submit"
      class="mt-6 w-full rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 sm:w-auto"
    >
      Continue
    </button>
  </div>
</form>
