// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ActivityMinute } from '../../../shared/plugins';
import { activityPercent, isIdleNow, isOver, newSession, segmentsOf, type Session } from '../segments';

/** Minutes from 10:`from` on, one for each number of active seconds. */
const minutes = (from: number, ...active: number[]): ActivityMinute[] =>
  active.map((activeSeconds, index) => ({
    startedAt: new Date(Date.UTC(2026, 11, 30, 10, from + index)).toISOString(),
    trackedSeconds: 60,
    activeSeconds,
  }));

const session = (...measured: ActivityMinute[]): Session => ({
  ...newSession('s', { taskId: 12, startedAt: '2026-12-30T10:07:30.000Z' }),
  minutes: measured,
});

describe('segments', () => {
  it('are cut at every ten minutes of the clock, wherever the timer was started', () => {
    const segments = segmentsOf(session(...minutes(7, 30, 30, 30, 60, 0)), 5);

    expect(segments).toMatchObject([
      { started_at: '2026-12-30T10:07:00.000Z', issue_id: 12, session_id: 's', tracked_seconds: 180, active_seconds: 90, idle_seconds: 0 },
      { started_at: '2026-12-30T10:10:00.000Z', tracked_seconds: 120, active_seconds: 60 },
    ]);
    expect(new Set(segments.map(({ id }) => id)).size).toBe(2);
    expect(activityPercent(segments[0])).toBe(50);
  });

  it('keep their id while they grow', () => {
    const before = segmentsOf(session(...minutes(7, 30)), 5);
    const after = segmentsOf(session(...minutes(7, 30, 30)), 5);

    expect(after[0].id).toBe(before[0].id);
  });

  it('are over when their ten minutes are, not ten minutes after the timer was started', () => {
    const [segment] = segmentsOf(session(...minutes(7, 30)), 5);

    expect(isOver(segment, Date.parse('2026-12-30T10:09:59Z'))).toBe(false);
    expect(isOver(segment, Date.parse('2026-12-30T10:10:00Z'))).toBe(true);
  });
});

describe('idle time', () => {
  it('is a stretch without input of the chosen length, from its first minute', () => {
    expect(segmentsOf(session(...minutes(0, 20, 0, 0, 0, 0)), 5)[0].idle_seconds).toBe(0);
    expect(segmentsOf(session(...minutes(0, 20, 0, 0, 0, 0, 0)), 5)[0].idle_seconds).toBe(300);
  });

  it('reaches back into the segment before', () => {
    const segments = segmentsOf(session(...minutes(7, 20, 0, 0, 0, 0, 0, 40)), 5);

    expect(segments.map(({ idle_seconds }) => idle_seconds)).toEqual([120, 180]);
  });

  it('does not add up over input, or over a time that was not measured', () => {
    expect(segmentsOf(session(...minutes(0, 0, 0, 0, 1, 0, 0, 0)), 5)[0].idle_seconds).toBe(0);
    expect(segmentsOf(session(...minutes(0, 0, 0, 0), ...minutes(5, 0, 0, 0)), 5)[0].idle_seconds).toBe(0);
  });

  it('is said of now only while it lasts', () => {
    expect(isIdleNow(session(...minutes(0, 20, 0, 0, 0, 0, 0)), 5)).toBe(true);
    expect(isIdleNow(session(...minutes(0, 20, 0, 0, 0, 0, 0, 3)), 5)).toBe(false);
    expect(isIdleNow(session(), 5)).toBe(false);
  });
});
