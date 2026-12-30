import { $, $$, browser, expect } from '@wdio/globals';
import { expectDashboard, openPrimaryView, signIn } from '../support/app.ts';

const timers = () => $('section[aria-label="Timers"]');

describe('the timer of a task', () => {
  before(signIn);

  it('goes on over a restart, and its time is logged on the task', async () => {
    const task = (await $$('[aria-label="Top tasks"] button[aria-label^="Open task #"]'))[0];
    const id = /#(\d+)/.exec((await task.getAttribute('aria-label')) ?? '')?.[1];
    await task.click();
    await $('button=Start timer').click();
    // By its label: WebDriver leaves the task's title out of the bar's text, because the title is cut off when it is long.
    const stop = () => $(`button[aria-label^="Stop the timer on #${id} "]`);
    await expect(stop()).toBeDisplayed();

    // A webview writes its storage to the disk a moment after the page does, and the restart ends it at once.
    await browser.pause(2000);
    await browser.reloadSession();
    await expectDashboard();
    await stop().click();

    const form = $(`form[aria-label="Log time on #${id}"]`);
    await expect($(`#log-hours-${id}`)).toHaveValue(/^0:0[1-9]$/);
    // The form is ready once the activities are there.
    await expect(form.$('option=Development')).toBeExisting();
    await form.$('button[type="submit"]').click();
    await expect($('//p[starts-with(normalize-space(.), "Logged 0.0")]')).toBeDisplayed();
    await expect(timers()).toHaveText(expect.stringContaining('No timer is running'));
  });

  it('starts from the bar on another screen, on a task that is searched for', async () => {
    await openPrimaryView('Settings');
    await $('button[aria-label="Start a timer"]').click();
    await $('#timer-picker input').setValue('Task 7');
    await $('//*[@id="timer-picker"]//li//button[.//span[normalize-space(.)="Task 7"]]').click();
    await expect($('button[aria-label="Stop the timer on #7 Task 7"]')).toBeDisplayed();
    await expect($('#timer-picker')).not.toBeExisting();
  });
});
