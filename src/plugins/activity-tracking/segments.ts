import type { ActivityMinute, PluginTimer } from '../../shared/plugins';

// How minutes of input activity become what the server gets. Time is cut in segments of ten minutes by the clock, as
// Hubstaff does it. Everything is worked out from the minutes, so a segment that turns out to be idle only later, because
// the user had left the desk before it ended, comes out differently the next time and is sent again under the same id.

/** One run of the timer on a task. */
export interface Session {
  /** A random UUID */
  id: string;
  taskId: number;
  /** When the timer was started */
  timerStartedAt: string;
  /** In the order they were measured */
  minutes: ActivityMinute[];
}

/** What is sent to the server for ten minutes or less of a session. The names are those of the server's API. */
export interface Segment {
  /** The session and the ten minutes, so sending a segment twice changes nothing on the server */
  id: string;
  session_id: string;
  issue_id: number;
  /** The start of the first minute that was measured, as an ISO 8601 time in UTC */
  started_at: string;
  tracked_seconds: number;
  active_seconds: number;
  /** Tracked seconds that belong to a stretch without any input, as long as the user chose or longer */
  idle_seconds: number;
}

const MINUTE_MS = 60_000;
export const SEGMENT_MS = 10 * MINUTE_MS;

const timeOf = (minute: ActivityMinute) => Date.parse(minute.startedAt);
const segmentStart = (minute: ActivityMinute) => Math.floor(timeOf(minute) / SEGMENT_MS) * SEGMENT_MS;

export function newSession(id: string, timer: PluginTimer): Session {
  return { id, taskId: timer.taskId, timerStartedAt: timer.startedAt, minutes: [] };
}

/** The minutes that belong to a stretch of at least `idleMinutes` minutes without any input. */
function idleMinutesOf(minutes: readonly ActivityMinute[], idleMinutes: number): Set<ActivityMinute> {
  const idle = new Set<ActivityMinute>();
  let stretch: ActivityMinute[] = [];
  const endStretch = () => {
    const seconds = stretch.reduce((sum, minute) => sum + minute.trackedSeconds, 0);
    // A minute by the clock can miss a second or two of measuring, so a stretch counts by its minutes as well.
    if (stretch.length >= idleMinutes || seconds >= idleMinutes * 60) stretch.forEach((minute) => idle.add(minute));
    stretch = [];
  };
  for (const minute of minutes) {
    const previous = stretch.at(-1);
    // The computer slept in between, so nothing is known about that time.
    if (previous && timeOf(minute) - timeOf(previous) > MINUTE_MS) endStretch();
    if (minute.activeSeconds === 0) stretch.push(minute);
    else endStretch();
  }
  endStretch();
  return idle;
}

/** Whether the user has not touched the keyboard or mouse for the last `idleMinutes` minutes of a session. */
export function isIdleNow(session: Session, idleMinutes: number): boolean {
  const last = session.minutes.at(-1);
  return last !== undefined && idleMinutesOf(session.minutes, idleMinutes).has(last);
}

/** The segments of a session, oldest first. */
export function segmentsOf(session: Session, idleMinutes: number): Segment[] {
  const idle = idleMinutesOf(session.minutes, idleMinutes);
  const segments = new Map<number, Segment>();
  for (const minute of session.minutes) {
    const start = segmentStart(minute);
    let segment = segments.get(start);
    if (!segment) {
      segment = {
        id: `${session.id}:${start / SEGMENT_MS}`,
        session_id: session.id,
        issue_id: session.taskId,
        started_at: minute.startedAt,
        tracked_seconds: 0,
        active_seconds: 0,
        idle_seconds: 0,
      };
      segments.set(start, segment);
    }
    segment.tracked_seconds += minute.trackedSeconds;
    segment.active_seconds += minute.activeSeconds;
    if (idle.has(minute)) segment.idle_seconds += minute.trackedSeconds;
  }
  return [...segments.values()];
}

/** Whether the ten minutes of a segment are over at `now`, a time in milliseconds. */
export const isOver = (segment: Segment, now: number): boolean =>
  Math.floor(Date.parse(segment.started_at) / SEGMENT_MS) * SEGMENT_MS + SEGMENT_MS <= now;

/** Active seconds of the tracked ones, in whole percent. */
export const activityPercent = (segment: Pick<Segment, 'tracked_seconds' | 'active_seconds'>): number =>
  segment.tracked_seconds === 0 ? 0 : Math.round((100 * segment.active_seconds) / segment.tracked_seconds);
