<script lang="ts">
  import UserMenu from '../UserMenu.svelte';
  import { unreadOutside } from '../lib/assistant-dock';
  import { formatClock } from '../lib/calendar';
  import { chats } from '../lib/chats';
  import { createProjectList, withChosenProject } from '../lib/screen-data';
  import { activeProject, activeServer, selectProject } from '../lib/store';
  import { openView } from '../lib/views';
  import { hoursPerDay } from '../lib/work-day';
  import { projectColor } from '../lib/project-colors';
  import { PLACES } from './navigation';

  /** The place the user is in */
  export let current: string;
  /** How many open tasks the user has, or null while that is not known. */
  export let taskCount: number | null;
  /** The hours logged today, or null while that is not known. */
  export let hoursToday: number | null;

  const { data, error, load } = createProjectList();

  $: if ($activeServer) void load($activeServer);
  $: signedIn = Boolean($activeServer?.apiToken);
  $: projects = withChosenProject($data.serverId === $activeServer?.id ? $data.projects : [], $activeProject);

  const main = PLACES.filter((place) => place.view !== 'settings');
  const item =
    'flex min-h-10 w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
  const look = (on: boolean) => (on ? 'bg-blue-100 font-semibold' : 'hover:bg-gray-200');
</script>

<div class="flex w-52 shrink-0 flex-col gap-5 bg-gray-100 px-3 py-4 text-[15px] text-gray-900">
  <UserMenu align="left" />

  <nav aria-label="Main" class="flex flex-col gap-0.5">
    {#each main as { view, title } (view)}
      <button type="button" aria-current={current === view ? 'page' : undefined} class="{item} {look(current === view)}" on:click={() => openView(view)}>
        <span class="flex-1">{title}</span>
        {#if view === 'todo' && taskCount !== null}
          <span class="text-[13px] font-normal text-gray-600">{taskCount} <span class="sr-only">open tasks</span></span>
        {:else if view === 'assistant' && $unreadOutside > 0}
          <span class="rounded-full bg-blue-600 px-1.5 text-xs font-semibold leading-5 text-white">{$unreadOutside} <span class="sr-only">new answers</span></span>
        {:else if view === 'assistant' && $chats.some((chat) => chat.asking)}
          <span class="text-[13px] font-normal text-gray-600">Thinking…</span>
        {/if}
      </button>
    {/each}
  </nav>

  {#if signedIn}
    <section aria-labelledby="workbench-projects" class="flex min-h-24 flex-1 flex-col gap-1">
      <h2 id="workbench-projects" class="px-2.5 text-[13px] text-gray-600">Projects</h2>
      <div class="-mx-1 flex min-h-0 flex-col gap-0.5 overflow-y-auto px-1 pb-1">
        <button
          type="button"
          aria-pressed={$activeProject === null}
          class="{item} {look($activeProject === null)}"
          on:click={() => $activeServer && selectProject($activeServer.id, null)}
        >
          <span aria-hidden="true" class="h-2 w-2 shrink-0 rounded-[2px] bg-gray-900"></span>
          All projects
        </button>
        {#each projects as project (project.id)}
          <button
            type="button"
            aria-pressed={$activeProject?.id === project.id}
            title={project.name}
            class="{item} {look($activeProject?.id === project.id)}"
            on:click={() => $activeServer && selectProject($activeServer.id, project)}
          >
            <span aria-hidden="true" class="h-2 w-2 shrink-0 rounded-[2px]" style="background: {projectColor(project.id).dot}"></span>
            <span class="min-w-0 truncate">{project.name}</span>
          </button>
        {/each}
      </div>
      {#if $error}<p role="status" class="px-2.5 text-xs text-red-700" title={$error}>Projects unavailable</p>{/if}
    </section>
  {/if}

  <div class="mt-auto flex flex-col gap-3">
    {#if hoursToday !== null}
      <div class="flex flex-col gap-1.5 px-2.5">
        <p class="flex justify-between text-[13px]"><span>Today</span> <span><strong>{formatClock(hoursToday)}</strong> of {formatClock($hoursPerDay)} <span class="sr-only">logged</span></span></p>
        <div aria-hidden="true" class="h-1.5 overflow-hidden rounded-full bg-gray-300">
          <div class="h-full bg-blue-600" style="width: {Math.min(100, (hoursToday / $hoursPerDay) * 100)}%"></div>
        </div>
      </div>
    {/if}
    <button type="button" aria-current={current === 'settings' ? 'page' : undefined} class="{item} {look(current === 'settings')}" on:click={() => openView('settings')}>
      Settings
    </button>
  </div>
</div>
