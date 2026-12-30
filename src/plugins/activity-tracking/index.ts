import {
  PLUGIN_API_VERSION,
  type ActivityMinute,
  type Plugin,
  type PluginContext,
  type PluginManifest,
  type PluginTimer,
  type RunningPlugin,
} from '../../shared/plugins';
import { activityPercent, isIdleNow, isOver, newSession, segmentsOf, type Segment, type Session } from './segments';

// Activity tracking, as Hubstaff has it: while the timer runs on a task, how much of the time the keyboard or mouse was
// used, in segments of ten minutes. It goes to the Redmine server the task is on, and nowhere else.

/** How long a session is kept on this computer, sent or not. */
const KEPT_MS = 14 * 24 * 60 * 60 * 1000;
/** How often segments that did not reach the server are tried again. */
const RETRY_MS = 60_000;
/** The most segments in one request. The server's requirements name the same number. */
const BATCH = 100;
const REPORT_ROWS = 20;

export const manifest: PluginManifest = {
  id: 'activity-tracking',
  name: 'Activity tracking',
  version: '0.1.0',
  apiVersion: PLUGIN_API_VERSION,
  description: 'Records how active you are at the computer while the timer runs on a task, and adds it to your work on the Redmine server.',
  records: [
    'For every ten minutes of a running timer: the task, the start time, and in how many seconds you used the keyboard or mouse.',
    'Time without any input, once it is as long as you choose below, is marked as idle.',
    'Never which keys you press, where you click, what is on the screen, or which programs and pages you use.',
    'It is sent to this Redmine server only. Who can see it there is decided by the people who run the server.',
  ],
  permissions: ['timer', 'input-activity'],
  serverFeature: { name: 'activity_tracking', minVersion: 1 },
  settings: [
    {
      key: 'idleMinutes',
      label: 'Mark as idle after',
      options: [
        { value: 5, label: '5 minutes' },
        { value: 10, label: '10 minutes' },
        { value: 20, label: '20 minutes' },
      ],
      default: 5,
    },
  ],
};

interface Saved {
  sessions: Session[];
  /** What the server has of each segment, or why it refused it, by segment id */
  answers: Record<string, { sent: string } | { refused: string }>;
}

/** What makes a segment worth sending again: its numbers. */
const contentOf = (segment: Segment) => `${segment.tracked_seconds}/${segment.active_seconds}/${segment.idle_seconds}`;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function savedFrom(value: unknown): Saved {
  const { sessions, answers } = (value ?? {}) as Partial<Saved>;
  return Array.isArray(sessions) && typeof answers === 'object' && answers !== null ? { sessions, answers } : { sessions: [], answers: {} };
}

async function start(context: PluginContext): Promise<RunningPlugin> {
  const { timer, inputActivity, server } = context;
  if (!timer || !inputActivity || !server) throw new Error('Activity tracking was started without what its manifest asks for.');
  const idleMinutes = context.settings.idleMinutes;

  const saved = savedFrom(await context.storage.load());
  let session: Session | null = null;
  let measuring = false;
  let problem: string | null = null;

  // The timer, the minutes and the retries all change the same data, so they take turns.
  let queue: Promise<void> = Promise.resolve();
  const inOrder = (task: () => Promise<void>): Promise<void> => {
    queue = queue.then(task).catch((error: unknown) => {
      problem = messageOf(error);
      show();
    });
    return queue;
  };

  function statusOf(segment: Segment): string {
    const answer = saved.answers[segment.id];
    if (!answer) return segment.session_id === session?.id && !isOver(segment, Date.now()) ? 'Recording' : 'Not sent yet';
    if ('refused' in answer) return `Refused: ${answer.refused}`;
    return answer.sent === contentOf(segment) ? 'Sent' : 'Not sent yet';
  }

  function show() {
    const segments = saved.sessions.flatMap((entry) => segmentsOf(entry, idleMinutes));
    const report = {
      columns: ['Started', 'Task', 'Activity', 'Idle', 'Server'],
      rows: segments
        .slice(-REPORT_ROWS)
        .reverse()
        .map((segment) => [
          new Date(segment.started_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }),
          `#${segment.issue_id}`,
          `${activityPercent(segment)}%`,
          `${Math.round(segment.idle_seconds / 60)} min`,
          statusOf(segment),
        ]),
    };
    if (session && measuring) {
      const idle = isIdleNow(session, idleMinutes) ? ' There was no input for a while, so this time is marked as idle.' : '';
      context.show({ state: 'recording', message: `Recording your activity on #${session.taskId}.${idle}${problem ? ` ${problem}` : ''}`, report });
    } else if (problem) context.show({ state: 'problem', message: problem, report });
    else context.show({ state: 'waiting', message: 'Nothing is recorded until you start the timer on a task.', report });
  }

  function add(minute: ActivityMinute) {
    if (session && minute.trackedSeconds > 0) session.minutes.push(minute);
  }

  /** Sends what is finished and not on the server yet. What fails stays, and is tried again later. */
  async function send() {
    const now = Date.now();
    const waiting = saved.sessions
      .flatMap((entry) => segmentsOf(entry, idleMinutes).filter((segment) => entry !== session || isOver(segment, now)))
      .filter((segment) => {
        const answer = saved.answers[segment.id];
        return !answer || ('sent' in answer && answer.sent !== contentOf(segment));
      });
    try {
      for (let first = 0; first < waiting.length; first += BATCH) {
        const batch = waiting.slice(first, first + BATCH);
        const answer = (await server!.post('segments', { segments: batch })) as {
          accepted?: unknown;
          rejected?: { id?: unknown; error?: unknown }[];
        } | null;
        const accepted = Array.isArray(answer?.accepted) ? answer.accepted : [];
        const rejected = Array.isArray(answer?.rejected) ? answer.rejected : [];
        for (const segment of batch) {
          const refusal = rejected.find(({ id }) => id === segment.id);
          if (refusal) saved.answers[segment.id] = { refused: String(refusal.error ?? 'no reason given') };
          else if (accepted.includes(segment.id)) saved.answers[segment.id] = { sent: contentOf(segment) };
        }
      }
      problem = null;
    } catch (error) {
      problem = `The activity could not be sent, and is tried again every minute. ${messageOf(error)}`;
    }
    if (waiting.length > 0) await keep();
  }

  async function keep() {
    const oldest = Date.now() - KEPT_MS;
    saved.sessions = saved.sessions.filter((entry) => entry === session || Date.parse(entry.minutes.at(-1)?.startedAt ?? '') >= oldest);
    const ids = new Set(saved.sessions.flatMap((entry) => segmentsOf(entry, idleMinutes).map(({ id }) => id)));
    saved.answers = Object.fromEntries(Object.entries(saved.answers).filter(([id]) => ids.has(id)));
    await context.storage.save(saved);
  }

  async function endSession() {
    if (!session) return;
    if (measuring) {
      measuring = false;
      const rest = await inputActivity!.stop();
      if (rest) add(rest);
    }
    session = null;
    await keep();
  }

  async function follow(next: PluginTimer | null) {
    if (session && next && session.taskId === next.taskId && session.timerStartedAt === next.startedAt) return;
    await endSession();
    if (next) {
      session = newSession(crypto.randomUUID(), next);
      saved.sessions.push(session);
      await inputActivity!.start((minute) => void inOrder(async () => {
        add(minute);
        await keep();
        await send();
        show();
      }));
      measuring = true;
    }
    show();
    await send();
    show();
  }

  show();
  const unsubscribe = timer.subscribe((next) => void inOrder(() => follow(next)));
  const retry = setInterval(() => void inOrder(async () => {
    await send();
    show();
  }), RETRY_MS);

  return {
    async stop() {
      unsubscribe();
      clearInterval(retry);
      await inOrder(endSession);
    },
  };
}

export const activityTracking: Plugin = { manifest, start };
