// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { API_KEY, ISSUE_COUNT, PASSWORD, USERNAME, createMockRedmine } from '../mock-redmine.mjs';
import { RedmineApiError, RedmineClient, RedmineMovedError, type FetchLike } from '../../../src/core/redmine/client';
import { signInWithPassword } from '../../../src/core/redmine/auth';

// The real Redmine client and sign-in, talking to the mock over real HTTP.

const TODAY = '2026-10-14';
const SLOW_MS = 200;

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createMockRedmine({ today: TODAY, delayMs: SLOW_MS });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('sign-in', () => {
  it('exchanges a password for the API key', async () => {
    const result = await signInWithPassword(baseUrl, USERNAME, PASSWORD);

    expect(result).toEqual({
      apiKey: API_KEY,
      user: { id: 1, login: 'alice', firstname: 'Alice', lastname: 'Example' },
    });
  });

  it('maps a wrong password to the friendly message', async () => {
    await expect(signInWithPassword(baseUrl, USERNAME, 'wrong')).rejects.toThrow('Invalid username or password.');
  });

  it('accepts the API key afterwards', async () => {
    const { user } = await new RedmineClient({ baseUrl, apiKey: API_KEY }).getCurrentUser();

    expect(user.login).toBe('alice');
  });

  it('answers 401 to an unknown API key', async () => {
    const error = await new RedmineClient({ baseUrl, apiKey: 'f'.repeat(40) }).getCurrentUser().catch((e) => e);

    expect(error).toBeInstanceOf(RedmineApiError);
    expect(error.status).toBe(401);
  });
});

describe('lists', () => {
  const client = () => new RedmineClient({ baseUrl, apiKey: API_KEY });

  it('pages through every assigned task, highest priority first', async () => {
    const tasks = await client().getAssignedTasks();

    expect(tasks).toHaveLength(ISSUE_COUNT);
    expect(new Set(tasks.map((task) => task.id)).size).toBe(ISSUE_COUNT);
    expect(tasks[0].priority.name).toBe('Immediate');
    expect(tasks.at(-1)?.priority.name).toBe('Low');
  });

  it('keeps only issues due in the requested range', async () => {
    const tasks = await client().getAssignedOpenIssues({ dueFrom: '2026-10-14', dueTo: '2026-10-16' });

    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks.every((task) => task.due_date! >= '2026-10-14' && task.due_date! <= '2026-10-16')).toBe(true);
  });

  it('keeps only time entries inside the requested range', async () => {
    const entries = await client().getTimeEntries({ from: '2026-10-05', to: '2026-10-09' });

    expect(entries).toHaveLength(5);
    expect(entries.map((entry) => entry.spent_on)).toEqual([
      '2026-10-05',
      '2026-10-06',
      '2026-10-07',
      '2026-10-08',
      '2026-10-09',
    ]);
  });

  it('lists the projects the user is a member of, and keeps the lists to one of them', async () => {
    const memberships = await client().getMemberships();
    expect(memberships.map((membership) => membership.project.name)).toEqual(['Website', 'Mobile app', 'Infrastructure']);

    const website = memberships[0].project.id;
    const tasks = await client().getAssignedTasks(website);
    const entries = await client().getTimeEntries({ from: '2026-10-05', to: '2026-10-09', projectId: website });

    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks.length).toBeLessThan(ISSUE_COUNT);
    expect(tasks.every((task) => task.project.id === website)).toBe(true);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((entry) => entry.project.id === website)).toBe(true);
  });
});

describe('redirects', () => {
  // Node follows redirects by default. The desktop HTTP client does not, so this is what the client sees there.
  const manualRedirects: FetchLike = (url, init) => fetch(url, { ...init, redirect: 'manual' });
  const clientFor = (path: string) => new RedmineClient({ baseUrl: `${baseUrl}${path}`, apiKey: API_KEY, fetch: manualRedirects });

  it('names the new address of a server that moved', async () => {
    const error = await clientFor('/moved').getCurrentUser().catch((e) => e);

    expect(error).toBeInstanceOf(RedmineMovedError);
    expect(error.status).toBe(301);
    expect(error.suggestedBaseUrl).toBe('https://elsewhere.example');
    expect(error.message).toBe('The server moved to https://elsewhere.example. Use that address as the server URL.');
  });

  it('recognises a list request that moved, query included', async () => {
    const error = await clientFor('/moved').getAssignedTasks().catch((e) => e);

    expect(error).toBeInstanceOf(RedmineMovedError);
    expect(error.suggestedBaseUrl).toBe('https://elsewhere.example');
  });

  it('does not offer the login page of a gateway as the server', async () => {
    const error = await clientFor('/sso').getCurrentUser().catch((e) => e);

    expect(error).toBeInstanceOf(RedmineMovedError);
    expect(error.status).toBe(302);
    expect(error.suggestedBaseUrl).toBeNull();
    expect(error.message).toContain('https://sso.example');
  });

  it('tells a moved server from wrong credentials when signing in', async () => {
    await expect(signInWithPassword(`${baseUrl}/moved`, USERNAME, PASSWORD, { fetch: manualRedirects })).rejects.toThrow(
      'The server moved to https://elsewhere.example.'
    );
  });
});

describe('like a real Redmine server', () => {
  it('sends no CORS headers, which is why requests are made outside the webview', async () => {
    const response = await fetch(`${baseUrl}/users/current.json`, { headers: { 'X-Redmine-API-Key': API_KEY } });

    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('asks for credentials with a Basic challenge', async () => {
    const response = await fetch(`${baseUrl}/issues.json`);

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain('Basic');
  });
});

describe('special servers', () => {
  it('/moved redirects every request to the new address', async () => {
    const response = await fetch(`${baseUrl}/moved/users/current.json?x=1`, { redirect: 'manual' });

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://elsewhere.example/users/current.json?x=1');
  });

  it('/sso redirects to a login page that does not contain the requested path', async () => {
    const response = await fetch(`${baseUrl}/sso/users/current.json`, { redirect: 'manual' });

    expect(response.status).toBe(302);
    expect(new URL(response.headers.get('location')!).host).toBe('sso.example');
    expect(response.headers.get('location')).not.toContain('current.json');
  });

  it('/slow answers like the plain server, but only after the delay', async () => {
    const started = performance.now();
    const response = await fetch(`${baseUrl}/slow/users/current.json`, { headers: { 'X-Redmine-API-Key': API_KEY } });

    expect(performance.now() - started).toBeGreaterThanOrEqual(SLOW_MS - 50);
    expect((await response.json()).user.login).toBe('alice');
  });
});


describe('one issue and one time entry', () => {
  const client = () => new RedmineClient({ baseUrl, apiKey: API_KEY });

  it('gives an issue with its history, attachments, subtasks and relations', async () => {
    const issue = await client().getIssue(21);

    expect(issue).toMatchObject({ id: 21, subject: 'Task 21', author: { name: 'Bob Builder' }, assigned_to: { name: 'Alice Example' } });
    expect(issue.description).toContain('Steps for task 21');
    expect(issue.journals?.map((journal) => journal.id)).toEqual([211, 212, 213]);
    expect(issue.journals?.[1].details).toContainEqual({ property: 'attr', name: 'status_id', old_value: '1', new_value: '2' });
    expect(issue.children).toEqual([{ id: 22, tracker: expect.any(Object), subject: 'Task 22' }]);
  });

  it('has issues with none of the optional parts', async () => {
    const issue = await client().getIssue(1);

    expect(issue.journals).toEqual([]);
    expect(issue.attachments).toEqual([]);
    expect(issue.children).toEqual([]);
    expect(issue.relations).toEqual([]);
  });

  it('adds the attachments of every fourth issue and the relations of every fifth', async () => {
    expect((await client().getIssue(4)).attachments?.[0]).toMatchObject({ filename: 'screenshot.png', filesize: 48_213 });
    expect((await client().getIssue(5)).relations?.[0]).toMatchObject({ issue_id: 5, issue_to_id: 7, relation_type: 'relates' });
  });

  it('leaves out what was not asked for', async () => {
    const response = await fetch(`${baseUrl}/issues/21.json`, { headers: { 'X-Redmine-API-Key': API_KEY } });
    const { issue } = (await response.json()) as { issue: Record<string, unknown> };

    expect(issue.subject).toBe('Task 21');
    for (const part of ['journals', 'attachments', 'children', 'relations']) expect(issue, part).not.toHaveProperty(part);
  });

  it('answers 404 for an issue that does not exist', async () => {
    const error = await client().getIssue(ISSUE_COUNT + 1).catch((e) => e);

    expect(error).toBeInstanceOf(RedmineApiError);
    expect(error.status).toBe(404);
  });

  it('answers 401 to a request without a key', async () => {
    const response = await fetch(`${baseUrl}/issues/1.json`);

    expect(response.status).toBe(401);
  });

  it('gives one time entry, and 404 for one that does not exist', async () => {
    const entry = await client().getTimeEntry(3);

    expect(entry).toMatchObject({ id: 3, user: { name: 'Alice Example' }, activity: { name: expect.any(String) } });
    expect(entry.created_on).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect((await client().getTimeEntry(100_000).catch((e) => e)).status).toBe(404);
  });

  it('gives the time entries of an issue, the latest day first', async () => {
    const entries = await client().getIssueTimeEntries(1);

    expect(entries.length).toBeGreaterThan(0);
    expect(entries.every((entry) => entry.issue?.id === 1)).toBe(true);
    const days = entries.map((entry) => entry.spent_on);
    expect(days).toEqual([...days].sort().reverse());
  });

  it('gives the names that the history refers to', async () => {
    const [statuses, priorities, trackers] = await Promise.all([
      client().getIssueStatuses(),
      client().getIssuePriorities(),
      client().getTrackers(),
    ]);

    expect(statuses.issue_statuses.find((status) => status.id === 2)?.name).toBe('In progress');
    expect(priorities.issue_priorities.find((priority) => priority.id === 4)?.name).toBe('Urgent');
    expect(trackers.trackers.map((tracker) => tracker.name)).toEqual(['Bug', 'Feature', 'Support']);
  });

  it('refuses an id that is not a whole number before it reaches the server', async () => {
    for (const id of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(client().getIssue(id), String(id)).rejects.toThrow('is not a Redmine id');
      await expect(client().getTimeEntry(id), String(id)).rejects.toThrow('is not a Redmine id');
      await expect(client().getIssueTimeEntries(id), String(id)).rejects.toThrow('is not a Redmine id');
    }
  });
});

describe('logging time', () => {
  const client = () => new RedmineClient({ baseUrl, apiKey: API_KEY });
  const entry = { issue_id: 5, spent_on: TODAY, hours: 1.5, activity_id: 9, comments: 'Written by the test' };

  it('lists the activities that time can be logged under', async () => {
    const { time_entry_activities } = await client().getTimeEntryActivities();

    expect(time_entry_activities.map((activity) => activity.name)).toEqual(['Development', 'Design', 'Testing']);
  });

  it('adds the entry to the time logged on the task', async () => {
    const before = await client().getIssueTimeEntries(5);

    await client().createTimeEntry(entry);

    const after = await client().getIssueTimeEntries(5);
    expect(after).toHaveLength(before.length + 1);
    const added = after.find((candidate) => candidate.comments === 'Written by the test');
    expect(added).toMatchObject({ hours: 1.5, spent_on: TODAY, activity: { id: 9, name: 'Design' }, issue: { id: 5 } });
  });

  it('refuses an entry that Redmine would refuse, with the status', async () => {
    const error = await client().createTimeEntry({ ...entry, activity_id: 999 }).catch((e) => e);

    expect(error).toBeInstanceOf(RedmineApiError);
    expect(error.status).toBe(422);
  });
});

describe('changing a time entry and a task', () => {
  const client = () => new RedmineClient({ baseUrl, apiKey: API_KEY });

  it('saves a change to the user\'s time entry, and the change is read back', async () => {
    const [entry] = (await client().getIssueTimeEntries(5)).slice(-1);

    await client().updateTimeEntry(entry.id, { hours: 2.25, comments: 'Changed by the test' });

    const after = await client().getTimeEntry(entry.id);
    expect(after).toMatchObject({ hours: 2.25, comments: 'Changed by the test' });
  });

  it('refuses a time entry change with a sentence the user can read', async () => {
    const [entry] = (await client().getIssueTimeEntries(5)).slice(-1);

    const error = await client().updateTimeEntry(entry.id, { activity_id: 999 }).catch((e) => e);

    expect(error).toBeInstanceOf(RedmineApiError);
    expect(error.status).toBe(422);
    expect(error.message).toBe('Activity is invalid.');
  });

  it('saves a change to an issue the user may change, and the change is read back', async () => {
    await client().updateIssue(1, { subject: 'Renamed by the test', status_id: 2, done_ratio: 60, due_date: '2030-01-02' });

    const issue = await client().getIssue(1);
    expect(issue).toMatchObject({ subject: 'Renamed by the test', status: { id: 2, name: 'In progress' }, done_ratio: 60, due_date: '2030-01-02' });
  });

  it('refuses a change to an issue assigned to someone else with 403', async () => {
    const error = await client().updateIssue(4, { subject: 'Not mine' }).catch((e) => e);

    expect(error).toBeInstanceOf(RedmineApiError);
    expect(error.status).toBe(403);
  });

  it('refuses a change Redmine finds invalid, and says each reason', async () => {
    const error = await client().updateIssue(1, { subject: '', done_ratio: 150 }).catch((e) => e);

    expect(error.status).toBe(422);
    expect(error.message).toBe('Subject cannot be blank. % Done is not included in the list.');
  });
});
