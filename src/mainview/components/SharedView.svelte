<script lang="ts">
  import AboutView from '../AboutView.svelte';
  import AssistantView from '../AssistantView.svelte';
  import CalendarView from '../CalendarView.svelte';
  import SettingsView from '../SettingsView.svelte';
  import SignInGate from '../SignInGate.svelte';
  import { activeProject, activeServer } from '../lib/store';
  import { closeView, type ViewId } from '../lib/views';

  // The views that are the same in every theme.

  export let view: ViewId;
  /** Whether it is on show */
  export let active: boolean;
</script>

{#if view === 'calendar'}
  <SignInGate server={$activeServer} {active}>
    {#if $activeServer}<CalendarView server={$activeServer} project={$activeProject} />{/if}
  </SignInGate>
{:else if view === 'assistant'}
  <AssistantView />
{:else if view === 'settings'}
  <SettingsView />
{:else if view === 'about'}
  <AboutView onClose={() => closeView('about')} />
{/if}
