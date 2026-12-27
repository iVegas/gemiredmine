import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import { followRecords, type RecordTrail } from '../record-trail';
import { openTask, openViews, openView, resetViews } from '../views';

describe('the trail of a theme without tabs', () => {
  let trail: RecordTrail;

  beforeEach(() => {
    resetViews();
    trail = followRecords(2);
    return () => trail.stop();
  });

  it('knows the place to go back to, and the tasks in the order the user looked at them', () => {
    openView('calendar');
    openTask('1', 10);
    openTask('1', 11);
    openTask('1', 10);
    expect(get(trail.origin)).toBe('calendar');
    expect(get(trail.looked)).toEqual(['task:1:11', 'task:1:10']);
  });

  it('closes the task looked at longest ago when there are too many', () => {
    for (const id of [10, 11, 12]) openTask('1', id);
    expect(get(trail.looked)).toEqual(['task:1:11', 'task:1:12']);
    expect(get(openViews)).not.toContain('task:1:10');
  });
});
