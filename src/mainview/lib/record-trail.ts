import { get, writable, type Readable } from 'svelte/store';
import { activeView, closeView, isDetailView, type DetailViewId, type ViewId } from './views';

export interface RecordTrail {
  /** The last place the user was in, which is where they go back to from a task */
  origin: Readable<ViewId>;
  /** The tasks and log entries the user looked at, the latest last */
  looked: Readable<DetailViewId[]>;
  stop(): void;
}

/**
 * Follows the user between places and records (tasks and log entries), for a theme without tabs. Records stay in the page
 * with what was typed in them; when there are more than `keep`, the one looked at longest ago is closed.
 */
export function followRecords(keep: number): RecordTrail {
  const origin = writable<ViewId>('dashboard');
  const looked = writable<DetailViewId[]>([]);
  const stop = activeView.subscribe((view) => {
    if (!isDetailView(view)) {
      origin.set(view);
      return;
    }
    const [oldest, ...rest] = [...get(looked).filter((other) => other !== view), view];
    if (rest.length < keep) {
      looked.set([oldest, ...rest]);
      return;
    }
    looked.set(rest);
    closeView(oldest);
  });
  return { origin, looked, stop };
}
