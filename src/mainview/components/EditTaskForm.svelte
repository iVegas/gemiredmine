<script lang="ts">
  import type { EditTaskFormState } from '../lib/task-screen';

  // The form that changes a task. What it does is in lib/task-screen.ts.

  export let taskId: number;
  export let form: EditTaskFormState;

  const { options, optionsError, draft, saving, saveError, close, submit } = form;
</script>

<form
  aria-label="Edit task #{taskId}"
  class="space-y-3 rounded-lg border border-gray-200 bg-white p-4 shadow"
  on:submit|preventDefault={submit}
>
  <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
    Subject
    <input type="text" required bind:value={$draft.subject} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
  </label>
  <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
    Description
    <textarea rows="6" bind:value={$draft.description} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"></textarea>
  </label>
  <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      Status
      <select required disabled={!$options} bind:value={$draft.statusId} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60">
        {#each $options?.statuses ?? [] as status (status.id)}
          <option value={status.id}>{status.name}</option>
        {/each}
      </select>
    </label>
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      Priority
      <select required disabled={!$options} bind:value={$draft.priorityId} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60">
        {#each $options?.priorities ?? [] as priority (priority.id)}
          <option value={priority.id}>{priority.name}</option>
        {/each}
      </select>
    </label>
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      Start date
      <input type="date" bind:value={$draft.startDate} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
    </label>
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      Due date
      <input type="date" bind:value={$draft.dueDate} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
    </label>
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      % Done
      <input type="number" min="0" max="100" step="10" bind:value={$draft.doneRatio} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
    </label>
    <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
      Estimated time
      <input type="text" inputmode="decimal" placeholder="8 or 2:30" bind:value={$draft.estimatedHours} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500" />
    </label>
  </div>
  <label class="flex flex-col gap-1 text-xs font-medium text-gray-700">
    Note, added to the history (optional)
    <textarea rows="2" bind:value={$draft.notes} class="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"></textarea>
  </label>

  {#if $optionsError}<p role="alert" class="text-sm text-red-700">The statuses and priorities cannot be loaded: {$optionsError}</p>{/if}
  {#if $saveError}<p role="alert" class="text-sm text-red-700">{$saveError}</p>{/if}

  <div class="flex flex-wrap justify-end gap-2">
    <button type="button" class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500" on:click={close}>
      Cancel
    </button>
    <button
      type="submit"
      disabled={$saving || !$options}
      class="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
    >
      {$saving ? 'Saving…' : 'Save'}
    </button>
  </div>
</form>
