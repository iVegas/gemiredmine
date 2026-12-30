<script lang="ts">
  import { reviewTimer, startTimer, timerOf, timers } from '../lib/timers';
  import TimerClock from './TimerClock.svelte';

  // The timer of one task: start it, stop it, or go on with it. Stopping it puts its time in the task's form.
  // The clock is not part of the button's name, which a screen reader would read again every second.

  export let serverId: string;
  export let taskId: number;
  export let subject: string;
  /** How the theme's buttons look */
  let look: string;
  export { look as class };

  $: timer = timerOf($timers, { serverId, taskId });
</script>

{#if timer?.running}
  <button type="button" class="{look} font-semibold" on:click={() => reviewTimer({ serverId, taskId })}>Stop timer <span aria-hidden="true"><TimerClock {timer} /></span></button>
{:else}
  <button type="button" class={look} on:click={() => startTimer({ serverId, taskId, subject })}>
    {#if timer}Continue timer <span aria-hidden="true"><TimerClock {timer} /></span>{:else}Start timer{/if}
  </button>
{/if}
