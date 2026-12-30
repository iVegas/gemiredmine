// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActivityMinute, PluginContext, PluginStatus, PluginTimer, RunningPlugin } from '../../../shared/plugins';
import { activityTracking } from '..';
import type { Segment } from '../segments';

const TIMER: PluginTimer = { taskId: 12, startedAt: '2026-12-30T10:00:00.000Z' };

const minute = (at: string, activeSeconds: number, trackedSeconds = 60): ActivityMinute => ({
  startedAt: `2026-12-30T${at}:00.000Z`,
  trackedSeconds,
  activeSeconds,
});

/** The app as the plugin sees it, with a server that takes everything unless told otherwise. */
function app() {
  let onTimer: (timer: PluginTimer | null) => void = () => {};
  let onMinute: ((minute: ActivityMinute) => void) | null = null;
  const state = {
    timer: null as PluginTimer | null,
    saved: null as unknown,
    /** The minute that has not ended when the measuring stops */
    rest: null as ActivityMinute | null,
    status: null as PluginStatus | null,
    posted: [] as Segment[][],
    answer: (segments: Segment[]): unknown => ({ accepted: segments.map(({ id }) => id), rejected: [] }),
    starts: 0,
  };
  const context: PluginContext = {
    settings: { idleMinutes: 5 },
    storage: { load: async () => structuredClone(state.saved), save: async (value) => void (state.saved = structuredClone(value)) },
    show: (status) => void (state.status = status),
    timer: {
      subscribe(listener) {
        onTimer = listener;
        listener(state.timer);
        return () => (onTimer = () => {});
      },
    },
    inputActivity: {
      start: async (listener) => {
        state.starts += 1;
        onMinute = listener;
      },
      stop: async () => {
        onMinute = null;
        return state.rest;
      },
    },
    server: {
      post: async (resource, body) => {
        expect(resource).toBe('segments');
        const { segments } = structuredClone(body) as { segments: Segment[] };
        state.posted.push(segments);
        return state.answer(segments);
      },
    },
  };
  return {
    state,
    context,
    measuring: () => onMinute !== null,
    async setTimer(timer: PluginTimer | null) {
      state.timer = timer;
      onTimer(timer);
      await settled();
    },
    /** One minute after another, each at the moment it is over */
    async pass(...measured: ActivityMinute[]) {
      for (const each of measured) {
        vi.setSystemTime(Date.parse(each.startedAt) + 60_000);
        onMinute?.(each);
        await settled();
      }
    },
  };
}

const settled = async () => {
  for (let turn = 0; turn < 30; turn++) await Promise.resolve();
};

let running: RunningPlugin | null = null;
const start = async (context: PluginContext) => {
  running = await activityTracking.start(context);
  await settled();
  return running;
};

const FIRST_TEN = ['10:00', '10:01', '10:02', '10:03', '10:04', '10:05', '10:06', '10:07', '10:08', '10:09'].map((at) => minute(at, 30));

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-30T10:00:00Z') });
});
afterEach(async () => {
  await running?.stop();
  running = null;
  vi.useRealTimers();
});

describe('activity tracking', () => {
  it('measures nothing until the timer runs, and says so', async () => {
    const { state, context, measuring, setTimer } = app();
    await start(context);

    expect(measuring()).toBe(false);
    expect(state.status).toMatchObject({ state: 'waiting' });

    await setTimer(TIMER);
    expect(measuring()).toBe(true);
    expect(state.status).toMatchObject({ state: 'recording', message: 'Recording your activity on #12.' });
  });

  it('records a timer that runs already when the app starts', async () => {
    const { state, context, measuring } = app();
    state.timer = TIMER;
    await start(context);

    expect(measuring()).toBe(true);
  });

  it('sends ten minutes once they are over', async () => {
    const { state, context, setTimer, pass } = app();
    await start(context);
    await setTimer(TIMER);

    await pass(...FIRST_TEN.slice(0, 9));
    expect(state.posted).toEqual([]);

    await pass(FIRST_TEN[9]);
    expect(state.posted).toHaveLength(1);
    expect(state.posted[0]).toMatchObject([{ issue_id: 12, started_at: '2026-12-30T10:00:00.000Z', tracked_seconds: 600, active_seconds: 300, idle_seconds: 0 }]);

    await pass(minute('10:10', 30));
    expect(state.posted).toHaveLength(1);
    expect(state.status?.report?.rows.map((row) => row.at(-1))).toEqual(['Recording', 'Sent']);
  });

  it('sends what is there when the timer stops, with the minute that was not over', async () => {
    const { state, context, setTimer, pass, measuring } = app();
    await start(context);
    await setTimer(TIMER);
    await pass(minute('10:00', 30));
    state.rest = minute('10:01', 5, 20);

    await setTimer(null);

    expect(measuring()).toBe(false);
    expect(state.posted).toMatchObject([[{ tracked_seconds: 80, active_seconds: 35 }]]);
    expect(state.status).toMatchObject({ state: 'waiting' });
  });

  it('starts another session when the timer goes to another task', async () => {
    const { state, context, setTimer, pass } = app();
    await start(context);
    await setTimer(TIMER);
    await pass(minute('10:00', 30));

    await setTimer({ taskId: 13, startedAt: '2026-12-30T10:01:00.000Z' });
    await pass(minute('10:01', 10));
    await setTimer(null);

    const sent = state.posted.flat();
    expect(sent.map(({ issue_id }) => issue_id)).toEqual([12, 13]);
    expect(sent[0].session_id).not.toBe(sent[1].session_id);
    expect(state.starts).toBe(2);
  });

  it('keeps what could not be sent, says why, and tries again', async () => {
    const { state, context, setTimer, pass } = app();
    const accept = state.answer;
    state.answer = () => {
      throw new Error('The server is down.');
    };
    await start(context);
    await setTimer(TIMER);
    await pass(minute('10:00', 30));
    await setTimer(null);
    expect(state.status).toMatchObject({ state: 'problem', message: expect.stringContaining('The server is down.') });

    state.answer = accept;
    await vi.advanceTimersByTimeAsync(60_000);
    await settled();

    expect(state.posted.at(-1)).toEqual(state.posted[0]);
    expect(state.status).toMatchObject({ state: 'waiting' });
    expect(state.status?.report?.rows[0].at(-1)).toBe('Sent');
  });

  it('sends what an earlier run of the app left behind', async () => {
    const first = app();
    first.state.answer = () => {
      throw new Error('offline');
    };
    await start(first.context);
    await first.setTimer(TIMER);
    await first.pass(minute('10:00', 30));
    await running?.stop();

    const second = app();
    second.state.saved = first.state.saved;
    await start(second.context);

    expect(second.state.posted).toMatchObject([[{ issue_id: 12, tracked_seconds: 60 }]]);
  });

  it('does not send again what the server refused, and shows the reason', async () => {
    const { state, context, setTimer, pass } = app();
    state.answer = ([segment]) => ({ accepted: [], rejected: [{ id: segment.id, error: 'The task is closed' }] });
    await start(context);
    await setTimer(TIMER);
    await pass(minute('10:00', 30));
    await setTimer(null);
    await vi.advanceTimersByTimeAsync(180_000);

    expect(state.posted).toHaveLength(1);
    expect(state.status?.report?.rows[0].at(-1)).toBe('Refused: The task is closed');
  });

  it('corrects a segment that turns out to be idle after it was sent', async () => {
    const { state, context, setTimer, pass } = app();
    await start(context);
    await setTimer(TIMER);
    await pass(...FIRST_TEN.slice(0, 7), minute('10:07', 0), minute('10:08', 0), minute('10:09', 0));
    expect(state.posted.at(-1)).toMatchObject([{ idle_seconds: 0 }]);

    await pass(minute('10:10', 0), minute('10:11', 0));

    expect(state.posted.at(-1)).toMatchObject([{ id: state.posted[0][0].id, idle_seconds: 180 }]);
    expect(state.status?.message).toContain('marked as idle');
  });

  it('stops measuring when it is turned off', async () => {
    const { context, setTimer, measuring } = app();
    await start(context);
    await setTimer(TIMER);

    await running?.stop();

    expect(measuring()).toBe(false);
  });
});
