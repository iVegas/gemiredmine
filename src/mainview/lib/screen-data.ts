import { get } from 'svelte/store';
import type { ServerAccess } from '../../shared/backend';
import type { RedmineIssue, RedmineReference, RedmineTimeEntry } from '../../core/redmine/types';
import { redmineApi } from './api';
import { monthBounds } from './calendar';
import { accessTo, createLoader } from './loader';
import { projectSelection, selectProject, type ServerConnection } from './store';

// What the screens load, apart from how a theme shows it. Each function gives a loader of its own, for one component.
// `load` does nothing while the user is not signed in to the server.

/** The time logged in a month, and the open tasks that are due in it. `month` counts from 0, as in Date. */
export function createMonthData() {
  const { load, ...state } = createLoader(
    async (access: ServerAccess, year: number, month: number, projectId?: number) => {
      const { from, to } = monthBounds(year, month);
      const [entries, tasks] = await Promise.all([
        redmineApi.listTimeEntries(access, { from, to, projectId }),
        redmineApi.listOpenTasks(access, { dueFrom: from, dueTo: to, projectId }),
      ]);
      return { entries, tasks };
    },
    { entries: [] as RedmineTimeEntry[], tasks: [] as RedmineIssue[] }
  );
  return {
    ...state,
    async load(server: ServerConnection, year: number, month: number, projectId?: number) {
      const access = accessTo(server);
      if (access) await load(access, year, month, projectId);
    },
  };
}

/** The open tasks assigned to the user. */
export function createMyTasks() {
  const { load, reset, ...state } = createLoader(
    (access: ServerAccess, projectId?: number) => redmineApi.listAssignedTasks(access, { projectId }),
    [] as RedmineIssue[]
  );
  let shown: string | null = null;
  return {
    ...state,
    async load(server: ServerConnection, projectId?: number) {
      // The same number is another task on another server, so a click must never reach the tasks of the one before.
      if (shown !== server.id) reset();
      shown = server.id;
      const access = accessTo(server);
      if (access) await load(access, projectId);
    },
  };
}

/** The time the user logged on one day, YYYY-MM-DD. */
export function createDayLog() {
  const { load, ...state } = createLoader(
    (access: ServerAccess, day: string) => redmineApi.listTimeEntries(access, { from: day, to: day }),
    [] as RedmineTimeEntry[]
  );
  return {
    ...state,
    async load(server: ServerConnection, day: string) {
      const access = accessTo(server);
      if (access && day) await load(access, day);
    },
  };
}

/** The time the user logged between two days, YYYY-MM-DD, both included. */
export function createRangeLog() {
  const { load, ...state } = createLoader(
    (access: ServerAccess, from: string, to: string) => redmineApi.listTimeEntries(access, { from, to }),
    [] as RedmineTimeEntry[]
  );
  return {
    ...state,
    async load(server: ServerConnection, from: string, to: string) {
      const access = accessTo(server);
      if (access) await load(access, from, to);
    },
  };
}

/** A task by its number, also one that is not assigned to the user. Null when there is none that the user can see. */
export function createTaskLookup() {
  const { load, ...state } = createLoader(
    async (access: ServerAccess, taskId: number) => (await redmineApi.listTasksById(access, [taskId]))[0] ?? null,
    null as RedmineIssue | null
  );
  return {
    ...state,
    async load(server: ServerConnection, taskId: number) {
      const access = accessTo(server);
      if (access) await load(access, taskId);
    },
  };
}

/** The projects the user takes part in on a server. A chosen project that is no longer one of them is let go. */
export function createProjectList() {
  const { load, ...state } = createLoader(
    async (access: ServerAccess, serverId: string) => {
      const projects = await redmineApi.listMyProjects(access);
      // A project that the user is no longer a member of is not kept: the views go back to every project.
      const chosen = get(projectSelection)[serverId];
      if (chosen && !projects.some((project) => project.id === chosen.id)) selectProject(serverId, null);
      return { serverId, projects };
    },
    { serverId: '', projects: [] as RedmineReference[] }
  );
  return {
    ...state,
    async load(server: ServerConnection) {
      const access = accessTo(server);
      if (access) await load(access, server.id);
    },
  };
}

/** The projects to offer: the chosen one is among them even before the list has loaded, so the screen shows what it uses. */
export function withChosenProject(projects: RedmineReference[], chosen: RedmineReference | null): RedmineReference[] {
  if (!chosen || projects.some((project) => project.id === chosen.id)) return projects;
  return [...projects, chosen].sort((a, b) => a.name.localeCompare(b.name));
}
