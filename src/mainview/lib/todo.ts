import type { RedmineIssue, RedmineReference } from '../../core/redmine/types';
import { addDays, fromDateKey, toDateKey, weekOf } from './calendar';

export interface PriorityGroup {
  priority: RedmineReference;
  tasks: RedmineIssue[];
}

/** Tasks due soonest first; tasks without a due date last. */
export function compareDueDates(a: RedmineIssue, b: RedmineIssue): number {
  if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
  if (a.due_date) return -1;
  if (b.due_date) return 1;
  return 0;
}

/**
 * Groups tasks by priority. Groups keep the order in which their first task appears, so a list
 * the server sorted by priority (highest first) gives the groups in that order. Within a group,
 * tasks due soonest come first.
 */
export function groupTasksByPriority(tasks: RedmineIssue[]): PriorityGroup[] {
  const groups = new Map<number, PriorityGroup>();
  for (const task of tasks) {
    let group = groups.get(task.priority.id);
    if (!group) {
      group = { priority: task.priority, tasks: [] };
      groups.set(task.priority.id, group);
    }
    group.tasks.push(task);
  }

  const ordered = [...groups.values()];
  for (const group of ordered) group.tasks.sort(compareDueDates);
  return ordered;
}

/** The distinct projects the tasks belong to, by name. */
export function listProjects(tasks: RedmineIssue[]): RedmineReference[] {
  const projects = new Map<number, RedmineReference>();
  for (const task of tasks) projects.set(task.project.id, task.project);
  return [...projects.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The tasks of one project, or all of them when no project is chosen. */
export function filterTasksByProject(tasks: RedmineIssue[], projectId: number | null): RedmineIssue[] {
  return projectId === null ? tasks : tasks.filter(task => task.project.id === projectId);
}

export function isOverdue(task: RedmineIssue, today: Date = new Date()): boolean {
  return Boolean(task.due_date) && task.due_date! < toDateKey(today);
}

/** Formats a YYYY-MM-DD date for display, reading it as a local date like the calendar does. */
export function formatDueDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export interface DueGroup {
  name: 'Overdue' | 'Today' | 'This week' | 'Later' | 'No due date';
  tasks: RedmineIssue[];
}

/** Groups tasks by how soon they are due, leaving out empty groups. In a group, the ones due soonest come first. */
export function groupTasksByDue(tasks: RedmineIssue[], today: string): DueGroup[] {
  const endOfWeek = weekOf(today)[6];
  const groups: DueGroup[] = (['Overdue', 'Today', 'This week', 'Later', 'No due date'] as const).map((name) => ({ name, tasks: [] }));
  const [overdue, dueToday, thisWeek, later, undated] = groups;
  for (const task of tasks) {
    const due = task.due_date;
    if (!due) undated.tasks.push(task);
    else if (due < today) overdue.tasks.push(task);
    else if (due === today) dueToday.tasks.push(task);
    else if (due <= endOfWeek) thisWeek.tasks.push(task);
    else later.tasks.push(task);
  }
  // The sort is stable, so tasks due on the same day stay in the order the server gave them: highest priority first.
  for (const group of groups) group.tasks.sort(compareDueDates);
  return groups.filter((group) => group.tasks.length > 0);
}

/** When a task is due, seen from today: "2 days late", "today", "tomorrow", or the date. */
export function describeDue(due: string, today: string): string {
  if (due === today) return 'today';
  if (due === addDays(today, 1)) return 'tomorrow';
  if (due < today) {
    // Rounded, because a day with a clock change is not 24 hours long.
    const late = Math.round((fromDateKey(today).getTime() - fromDateKey(due).getTime()) / (24 * 60 * 60 * 1000));
    return late === 1 ? '1 day late' : `${late} days late`;
  }
  const sameYear = due.slice(0, 4) === today.slice(0, 4);
  return fromDateKey(due).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** The tasks whose title holds every word of the text, or whose number starts with it ("12" or "#12"). */
export function findTasks(tasks: RedmineIssue[], text: string): RedmineIssue[] {
  const query = text.trim().toLowerCase();
  if (query === '') return tasks;
  const number = query.replace(/^#/, '');
  const words = query.split(/\s+/);
  return tasks.filter((task) => {
    const title = task.subject.toLowerCase();
    return words.every((word) => title.includes(word)) || (/^\d+$/.test(number) && String(task.id).startsWith(number));
  });
}

/** The task number that the text is ("12" or "#12"), or null when it is something else. */
export function taskNumber(text: string): number | null {
  const match = /^#?([1-9]\d{0,14})$/.exec(text.trim());
  return match ? Number(match[1]) : null;
}
