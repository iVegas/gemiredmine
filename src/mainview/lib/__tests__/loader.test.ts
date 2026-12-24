import { get } from 'svelte/store';
import { describe, expect, it, vi } from 'vitest';
import { accessTo, createLoader } from '../loader';

/** A fetch whose answers the test gives itself, in the order it likes. */
function heldFetch() {
  const calls: Record<string, { resolve: (value: string[]) => void; reject: (error: unknown) => void }> = {};
  const fetch = vi.fn((key: string) => new Promise<string[]>((resolve, reject) => (calls[key] = { resolve, reject })));
  return { fetch, calls };
}

describe('createLoader', () => {
  it('keeps the last data while newer data is loading', async () => {
    const { fetch, calls } = heldFetch();
    const { data, loading, load } = createLoader(fetch, []);
    const first = load('a');
    expect(get(loading)).toBe(true);
    calls.a.resolve(['one']);
    await first;
    expect(get(data)).toEqual(['one']);
    expect(get(loading)).toBe(false);

    void load('b');
    expect(get(data)).toEqual(['one']);
    expect(get(loading)).toBe(true);
  });

  it('ignores an answer, or a failure, that a newer load has overtaken', async () => {
    const { fetch, calls } = heldFetch();
    const { data, loading, error, load } = createLoader(fetch, []);
    const loads = [load('a'), load('b'), load('c')];
    calls.a.resolve(['old']);
    calls.b.reject(new Error('old failure'));
    await Promise.all(loads.slice(0, 2));
    expect(get(data)).toEqual([]);
    expect(get(error)).toBe('');
    expect(get(loading)).toBe(true);

    calls.c.resolve(['new']);
    await loads[2];
    expect(get(data)).toEqual(['new']);
    expect(get(loading)).toBe(false);
  });

  it('says why a load failed and shows no data with it, until the next load', async () => {
    const { fetch, calls } = heldFetch();
    const { data, error, load } = createLoader(fetch, []);
    const first = load('a');
    calls.a.resolve(['one']);
    await first;
    const second = load('b');
    calls.b.reject(new Error('No connection'));
    await second;
    expect(get(error)).toBe('No connection');
    expect(get(data)).toEqual([]);

    void load('c');
    expect(get(error)).toBe('');
  });
});

describe('accessTo', () => {
  it('is null while the user is not signed in', () => {
    const server = { id: '1', name: 'Dev', url: 'https://dev.local' };
    expect(accessTo(server)).toBeNull();
    expect(accessTo({ ...server, apiToken: 'key' })).toEqual({ baseUrl: 'https://dev.local', apiKey: 'key' });
  });
});
