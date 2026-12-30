<script lang="ts">
  import { formatTimestamp } from '../lib/task-details';
  import type { TaskTimer } from '../lib/timers';

  /** Says in a form that its hours are those of a timer. The day it was started shows a timer that was forgotten. */
  export let timer: TaskTimer;
</script>

<p role="status" class="text-sm text-gray-700">
  From the timer, last started {formatTimestamp(new Date(timer.startedAt).toISOString())}. Logging this time clears the timer.
</p>
