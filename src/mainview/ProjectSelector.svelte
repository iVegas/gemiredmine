<script lang="ts">
  // The project the views show. "All projects" is the default: every project the user takes part in on the server.
  // The list is the projects the user is a member of there. The choice is shared with every window (see windows.ts).
  import { createProjectList, withChosenProject } from './lib/screen-data';
  import { activeProject, activeServer, selectProject } from './lib/store';

  const { data, loading, error, load } = createProjectList();

  $: if ($activeServer) void load($activeServer);

  // The projects of the server before this one are not offered while this one's are loading.
  $: projects = $data.serverId === $activeServer?.id ? $data.projects : [];
  $: choices = withChosenProject(projects, $activeProject);

  function handleChange(event: Event) {
    const serverId = $activeServer?.id;
    if (!serverId) return;
    const value = (event.currentTarget as HTMLSelectElement).value;
    selectProject(serverId, choices.find((project) => String(project.id) === value) ?? null);
  }
</script>

{#if $activeServer?.apiToken}
  <div class="flex min-w-0 items-center gap-2">
    <span aria-hidden="true" class="hidden text-sm text-gray-600 md:inline">Project</span>
    <select
      aria-label="Project"
      aria-busy={$loading}
      class="min-w-0 max-w-[9rem] truncate rounded-md border border-gray-300 bg-white py-1.5 pl-2 pr-7 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 md:max-w-[14rem]"
      value={$activeProject ? String($activeProject.id) : ''}
      on:change={handleChange}
    >
      <option value="">All projects</option>
      {#each choices as project (project.id)}
        <option value={String(project.id)}>{project.name}</option>
      {/each}
    </select>
    {#if $error}
      <span role="status" class="text-xs text-red-700" title={$error}>Projects unavailable</span>
    {/if}
  </div>
{/if}
