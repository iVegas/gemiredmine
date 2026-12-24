import { describe, it, expect } from 'vitest';
import { describeDue, filterTasksByProject, findTasks, groupTasksByDue, taskNumber, groupTasksByPriority, isOverdue, formatDueDate, listProjects } from '../todo';
import type { RedmineIssue } from '../../../core/redmine/types';

const urgent = { id: 4, name: 'Urgent' };
const high = { id: 3, name: 'High' };
const normal = { id: 2, name: 'Normal' };

function task(id: number, priority: { id: number; name: string }, due_date?: string | null): RedmineIssue {
  return {
    id,
    subject: `Task ${id}`,
    due_date,
    priority,
    project: { id: 1, name: 'Shop' },
    tracker: { id: 1, name: 'Task' },
    status: { id: 1, name: 'New' },
  };
}

describe('groupTasksByPriority', () => {
  it('groups tasks by priority in the order the server sorted them', () => {
    const groups = groupTasksByPriority([task(1, urgent), task(2, high), task(3, urgent), task(4, normal)]);

    expect(groups.map(group => group.priority.name)).toEqual(['Urgent', 'High', 'Normal']);
    expect(groups[0].tasks.map(t => t.id)).toEqual([1, 3]);
  });

  it('orders tasks in a group by due date, with undated tasks last', () => {
    const [group] = groupTasksByPriority([
      task(1, high, null),
      task(2, high, '2026-11-02'),
      task(3, high, '2026-10-20'),
      task(4, high),
    ]);

    expect(group.tasks.map(t => t.id)).toEqual([3, 2, 1, 4]);
  });

  it('returns no groups for no tasks', () => {
    expect(groupTasksByPriority([])).toEqual([]);
  });
});

describe('project filter', () => {
  const shop = { id: 1, name: 'Shop' };
  const docs = { id: 2, name: 'Docs' };
  const inProject = (id: number, project: { id: number; name: string }): RedmineIssue => ({ ...task(id, high), project });
  const tasks = [inProject(1, shop), inProject(2, docs), inProject(3, shop)];

  it('lists each project once, by name', () => {
    expect(listProjects(tasks)).toEqual([docs, shop]);
    expect(listProjects([])).toEqual([]);
  });

  it('keeps every task when no project is chosen', () => {
    expect(filterTasksByProject(tasks, null)).toBe(tasks);
  });

  it('keeps only the tasks of the chosen project', () => {
    expect(filterTasksByProject(tasks, 1).map(t => t.id)).toEqual([1, 3]);
    expect(filterTasksByProject(tasks, 2).map(t => t.id)).toEqual([2]);
    expect(filterTasksByProject(tasks, 99)).toEqual([]);
  });
});

describe('isOverdue', () => {
  const today = new Date(2026, 9, 14);

  it('is true only for due dates before today', () => {
    expect(isOverdue(task(1, high, '2026-10-13'), today)).toBe(true);
    expect(isOverdue(task(1, high, '2026-10-14'), today)).toBe(false);
    expect(isOverdue(task(1, high, '2026-10-15'), today)).toBe(false);
    expect(isOverdue(task(1, high, null), today)).toBe(false);
  });
});

describe('formatDueDate', () => {
  it('reads the date as a local date', () => {
    const expected = new Date(2026, 0, 1).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

    expect(formatDueDate('2026-01-01')).toBe(expected);
  });
});

describe('groupTasksByDue', () => {
  // 2026-12-23 is a Wednesday, so its week ends on Sunday the 27th.
  const today = '2026-12-23';

  it('groups by how soon a task is due, soonest first, and leaves out empty groups', () => {
    const groups = groupTasksByDue(
      [task(1, high, '2026-12-28'), task(2, high), task(3, high, '2026-12-27'), task(4, high, '2026-12-01'), task(5, high, '2026-12-24')],
      today
    );
    expect(groups.map(({ name, tasks }) => [name, tasks.map(({ id }) => id)])).toEqual([
      ['Overdue', [4]],
      ['This week', [5, 3]],
      ['Later', [1]],
      ['No due date', [2]],
    ]);
  });

  it('keeps the order of the server, highest priority first, for tasks due on the same day', () => {
    const [group] = groupTasksByDue([task(9, urgent, today), task(2, normal, today)], today);
    expect([group.name, ...group.tasks.map(({ id }) => id)]).toEqual(['Today', 9, 2]);
  });
});

describe('describeDue', () => {
  it.each([
    ['2026-12-23', 'today'],
    ['2026-12-24', 'tomorrow'],
    ['2026-12-22', '1 day late'],
    ['2026-12-01', '22 days late'],
  ])('says %s as "%s"', (due, text) => {
    expect(describeDue(due, '2026-12-23')).toBe(text);
  });

  it('counts whole days over a change of the clocks', () => {
    expect(describeDue('2026-03-01', '2026-04-01')).toBe('31 days late');
    expect(describeDue('2026-10-01', '2026-11-30')).toBe('60 days late');
  });

  it('names the year only when it is another one', () => {
    expect(describeDue('2026-12-30', '2026-12-23')).not.toContain('2026');
    expect(describeDue('2027-01-08', '2026-12-23')).toContain('2027');
  });
});

describe('findTasks', () => {
  const tasks = [{ ...task(12, high), subject: 'Fix the login form' }, { ...task(120, high), subject: 'Form for photos' }, { ...task(7, high), subject: 'Release 12' }];
  const ids = (text: string) => findTasks(tasks, text).map(({ id }) => id);

  it('finds every word of a title, in any order and case', () => {
    expect(ids('FORM login')).toEqual([12]);
    expect(ids(' form ')).toEqual([12, 120]);
    expect(ids('')).toEqual([12, 120, 7]);
  });

  it('finds a number by its start, with and without #, and in titles', () => {
    expect(ids('12')).toEqual([12, 120, 7]);
    expect(ids('#120')).toEqual([120]);
  });
});

describe('taskNumber', () => {
  it.each([['12', 12], ['#12', 12], [' #7 ', 7], ['0', null], ['12a', null], ['', null], ['1 2', null]])('reads "%s" as %s', (text, number) => {
    expect(taskNumber(text)).toBe(number);
  });
});
