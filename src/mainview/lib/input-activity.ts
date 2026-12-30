import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type { ActivityMinute } from '../../shared/plugins';
import { hasDesktopBackend } from './bridge';

// Measuring whether the keyboard or mouse is in use (src-tauri/src/input_activity.rs). It runs on the Rust side, because
// a webview slows its timers down while its window is hidden, and knows nothing of other windows. Only the main window
// uses this, and one measurement serves every plugin that asks for it.

const MINUTE_EVENT = 'input-activity-minute';

type Listener = (minute: ActivityMinute) => void;
const listeners = new Set<Listener>();
let listening: Promise<UnlistenFn> | null = null;

/** What the Rust side says of a minute: when it began, in seconds since 1970, and what was measured. */
interface MeasuredMinute {
  startedAt: number;
  trackedSeconds: number;
  activeSeconds: number;
}

const toMinute = ({ startedAt, trackedSeconds, activeSeconds }: MeasuredMinute): ActivityMinute => ({
  startedAt: new Date(startedAt * 1000).toISOString(),
  trackedSeconds,
  activeSeconds,
});

/** Tauri's commands reject with a bare string. */
const toError = (error: unknown): Error => (error instanceof Error ? error : new Error(String(error)));

/** Why this device cannot say whether the keyboard or mouse is in use, in words for the user, or null when it can. */
export async function inputActivityProblem(): Promise<string | null> {
  if (!hasDesktopBackend()) return 'Input activity can only be measured in the installed app.';
  try {
    return await invoke<string | null>('input_activity_problem');
  } catch (error) {
    return toError(error).message;
  }
}

/** Measures for `listener` until `stopInputActivity`. Each minute by the clock is reported once it is over. */
export async function startInputActivity(listener: Listener): Promise<void> {
  listening ??= listen<MeasuredMinute>(MINUTE_EVENT, ({ payload }) => {
    const minute = toMinute(payload);
    for (const receive of [...listeners]) receive(minute);
  });
  await listening;
  listeners.add(listener);
  if (listeners.size > 1) return;
  try {
    await invoke('input_activity_start');
  } catch (error) {
    listeners.delete(listener);
    throw toError(error);
  }
}

/** Ends the measuring for `listener`. Gives the minute that is not over yet, or null when nothing of it was measured. */
export async function stopInputActivity(listener: Listener): Promise<ActivityMinute | null> {
  if (!listeners.has(listener)) return null;
  // While someone else still listens, the minute goes on, and this listener goes without the start of it.
  const last = listeners.size === 1;
  try {
    const rest = last ? await invoke<MeasuredMinute | null>('input_activity_stop') : null;
    return rest ? toMinute(rest) : null;
  } catch (error) {
    throw toError(error);
  } finally {
    listeners.delete(listener);
  }
}
