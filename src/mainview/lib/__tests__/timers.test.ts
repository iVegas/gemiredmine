import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';

const MINUTE = 60_000;
const login = { serverId: 's1', taskId: 42, subject: 'Fix the login' };
const docs = { serverId: 's1', taskId: 7, subject: 'Write the docs' };

/** The module as a new start of the app loads it. */
async function freshStart() {
  vi.resetModules();
  return import('../timers');
}

describe('timers', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 9, 0) });
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('counts from the start until it is stopped, and opens the task to log it', async () => {
    const { timers, startTimer, reviewTimer, reviewing, countedAt } = await freshStart();
    const { activeView } = await import('../views');
    startTimer(login);
    vi.advanceTimersByTime(20 * MINUTE);
    expect(countedAt(get(timers)[0], Date.now())).toBe(20 * MINUTE);

    reviewTimer(login);
    vi.advanceTimersByTime(20 * MINUTE);

    expect(get(timers)).toEqual([expect.objectContaining({ ...login, running: false, counted: 20 * MINUTE })]);
    expect(get(reviewing)).toEqual({ serverId: 's1', taskId: 42 });
    expect(get(activeView)).toBe('task:s1:42');
  });

  it('runs one at a time: starting another stops the first, which keeps its time and can go on', async () => {
    const { timers, startTimer } = await freshStart();
    startTimer(login);
    vi.advanceTimersByTime(10 * MINUTE);
    startTimer(docs);
    vi.advanceTimersByTime(5 * MINUTE);
    startTimer(login);
    vi.advanceTimersByTime(MINUTE);
    startTimer(login);

    expect(get(timers)).toEqual([
      { ...login, running: true, startedAt: Date.now() - MINUTE, counted: 10 * MINUTE },
      expect.objectContaining({ ...docs, running: false, counted: 5 * MINUTE }),
    ]);
  });

  it('goes on counting while the app is closed', async () => {
    (await freshStart()).startTimer(login);
    vi.advanceTimersByTime(45 * MINUTE);

    const { timers, countedAt } = await freshStart();

    expect(countedAt(get(timers)[0], Date.now())).toBe(45 * MINUTE);
  });

  it('starts empty when what was kept cannot be read, and leaves out what is not a timer', async () => {
    localStorage.setItem('gemiredmine.timers', '{nonsense');
    expect(get((await freshStart()).timers)).toEqual([]);

    const kept = { ...login, running: false, startedAt: 1, counted: MINUTE };
    localStorage.setItem('gemiredmine.timers', JSON.stringify([null, { ...docs, running: true }, kept]));
    expect(get((await freshStart()).timers)).toEqual([kept]);
  });

  it('does not count backwards when the clock of the computer was set back', async () => {
    const { timers, startTimer, countedAt } = await freshStart();
    startTimer(login);
    expect(countedAt(get(timers)[0], Date.now() - MINUTE)).toBe(0);
  });

  it('tells tasks with the same number on two servers apart', async () => {
    const { timers, startTimer, discardTimer } = await freshStart();
    startTimer(login);
    startTimer({ ...login, serverId: 's2' });
    discardTimer(login);
    expect(get(timers).map(({ serverId }) => serverId)).toEqual(['s2']);
  });

  it('is gone once its time is logged, and keeps what it counted since when it was started again meanwhile', async () => {
    const { timers, startTimer, reviewTimer, settleTimer, countedAt } = await freshStart();
    startTimer(login);
    vi.advanceTimersByTime(30 * MINUTE);
    reviewTimer(login);
    const [logged] = get(timers);

    startTimer(login);
    vi.advanceTimersByTime(2 * MINUTE);
    settleTimer(logged);
    expect(countedAt(get(timers)[0], Date.now())).toBe(2 * MINUTE);

    reviewTimer(login);
    settleTimer(get(timers)[0]);
    expect(get(timers)).toEqual([]);
    expect(localStorage.getItem('gemiredmine.timers')).toBe('[]');
  });

  it('shows seconds, and logs whole minutes, one at least', async () => {
    const { formatTimer, hoursToLog } = await freshStart();
    const stopped = (counted: number) => ({ ...login, running: false, startedAt: 0, counted });
    expect(formatTimer(3_909_999)).toBe('1:05:09');
    expect(hoursToLog(stopped(3_909_999))).toBe('1:05');
    expect(hoursToLog(stopped(4000))).toBe('0:01');
  });
});
