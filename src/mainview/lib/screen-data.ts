import type { ServerAccess } from '../../shared/backend';
import type { RedmineIssue, RedmineTimeEntry } from '../../core/redmine/types';
import { redmineApi } from './api';
import { monthBounds } from './calendar';
import { accessTo, createLoader } from './loader';
import type { ServerConnection } from './store';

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
  const { load, ...state } = createLoader(
    (access: ServerAccess, projectId?: number) => redmineApi.listAssignedTasks(access, { projectId }),
    [] as RedmineIssue[]
  );
  return {
    ...state,
    async load(server: ServerConnection, projectId?: number) {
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
