import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';

async function freshStart() {
  vi.resetModules();
  return import('../work-day');
}

describe('the hours of a working day', () => {
  beforeEach(() => localStorage.clear());

  it('are 8 until the user says otherwise, and are kept for the next start', async () => {
    const first = await freshStart();
    expect(get(first.hoursPerDay)).toBe(8);
    first.setHoursPerDay(7.5);
    expect(get((await freshStart()).hoursPerDay)).toBe(7.5);
  });

  it.each([0, -1, 25, Number.NaN])('are not changed to %s', async (hours) => {
    const { hoursPerDay, setHoursPerDay } = await freshStart();
    setHoursPerDay(hours);
    expect(get(hoursPerDay)).toBe(8);
  });

  it('are 8 when what was kept cannot be a day', async () => {
    localStorage.setItem('gemiredmine.hoursPerDay', 'many');
    expect(get((await freshStart()).hoursPerDay)).toBe(8);
  });
});
