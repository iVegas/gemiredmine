import { $, $$, expect } from '@wdio/globals';
import { openPrimaryView, signIn, tabTitles } from '../support/app.ts';

describe('task and log entry tabs', () => {
  before(signIn);

  it('opens a task from the dashboard in a tab of its own', async () => {
    const button = (await $$('[aria-label="Top tasks"] button[aria-label^="Open task #"]'))[0];
    const label = await button.getAttribute('aria-label');
    const id = /#(\d+)/.exec(label ?? '')?.[1];
    expect(id).toBeDefined();
    await button.click();
    await expect($(`#task-${id}-heading`)).toBeDisplayed();
    await expect($(`#task-${id}-heading`)).toHaveText(expect.stringContaining(`#${id}`));
    expect((await tabTitles()).some(title => title.includes(`#${id}`))).toBe(true);
  });

  it('opens a log entry from the calendar in a tab of its own', async () => {
    await openPrimaryView('Calendar');
    await expect($$('button[aria-label^="Open log entry #"]')).toBeElementsArrayOfSize({ gte: 1 });
    const button = (await $$('button[aria-label^="Open log entry #"]'))[0];
    const id = /#(\d+)/.exec((await button.getAttribute('aria-label')) ?? '')?.[1];
    await button.click();
    expect((await tabTitles()).some(title => title.includes(`#${id}`))).toBe(true);
  });
});
