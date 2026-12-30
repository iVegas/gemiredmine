import { $, $$, browser, expect } from '@wdio/globals';
import { expectDashboard, signIn } from '../support/app.ts';

const timers = () => $('section[aria-label="Timers"]');

describe('the timer of a task', () => {
  before(signIn);

  it('goes on over a restart, and its time is logged on the task', async () => {
    const task = (await $$('[aria-label="Top tasks"] button[aria-label^="Open task #"]'))[0];
    const id = /#(\d+)/.exec((await task.getAttribute('aria-label')) ?? '')?.[1];
    await task.click();
    await $('button=Start timer').click();
    await expect(timers()).toHaveText(expect.stringContaining(`#${id} `));

    // A webview writes its storage to the disk a moment after the page does, and the restart ends it at once.
    await browser.pause(2000);
    await browser.reloadSession();
    await expectDashboard();
    await $(`button[aria-label^="Stop the timer on #${id} "]`).click();

    const form = $(`form[aria-label="Log time on #${id}"]`);
    await expect($(`#log-hours-${id}`)).toHaveValue(/^0:0[1-9]$/);
    // The form is ready once the activities are there.
    await expect(form.$('option=Development')).toBeExisting();
    await form.$('button[type="submit"]').click();
    await expect($('//p[starts-with(normalize-space(.), "Logged 0.0")]')).toBeDisplayed();
    await expect(timers()).not.toBeExisting();
  });
});
