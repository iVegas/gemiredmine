import { writable, type Readable } from 'svelte/store';
import type { ServerAccess } from '../../shared/backend';
import type { ServerConnection } from './store';

/** An error in words for the user. */
export const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** How to reach a server, or null while the user is not signed in to it. */
export const accessTo = (server: ServerConnection): ServerAccess | null =>
  server.apiToken ? { baseUrl: server.url, apiKey: server.apiToken } : null;

export interface Loader<T, A extends unknown[]> {
  /** What was loaded last. It stays while newer data is loading, and is empty after a failure. */
  data: Readable<T>;
  loading: Readable<boolean>;
  /** Why the last load failed, in words for the user, or an empty string. */
  error: Readable<string>;
  load(...args: A): Promise<void>;
  /** Empties it, and ignores a load that is under way. For data that would be wrong until the next load is done. */
  reset(): void;
}

/**
 * Loads the data of a part of the screen. Only the newest load counts: the answer for a server, a month or a project
 * that the user has moved on from is ignored.
 */
export function createLoader<T, A extends unknown[]>(fetch: (...args: A) => Promise<T>, empty: T): Loader<T, A> {
  const data = writable(empty);
  const loading = writable(false);
  const error = writable('');
  let latestRequest = 0;

  async function load(...args: A) {
    const request = ++latestRequest;
    loading.set(true);
    error.set('');
    try {
      const loaded = await fetch(...args);
      if (request !== latestRequest) return;
      data.set(loaded);
    } catch (err) {
      if (request !== latestRequest) return;
      data.set(empty);
      error.set(describeError(err));
    } finally {
      if (request === latestRequest) loading.set(false);
    }
  }

  function reset() {
    latestRequest += 1;
    data.set(empty);
    error.set('');
    loading.set(false);
  }

  return { data, loading, error, load, reset };
}
