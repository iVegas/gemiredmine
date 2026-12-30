<script lang="ts">
  import { countedAt, formatTimer, now, type TaskTimer } from '../lib/timers';

  /** What a timer has counted, moving while it runs. */
  export let timer: TaskTimer;
</script>

<span role="timer" class="tabular-nums">{formatTimer(countedAt(timer, $now))}</span>
