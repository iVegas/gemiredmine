import { $, $$, browser, expect } from '@wdio/globals';
import { SERVER_NAME, openPrimaryView, signIn, textOnScreen } from '../support/app.ts';

const plugin = () => $('//label[.//span[normalize-space(.)="Activity tracking"]]//input[@type="checkbox"]');
const recording = () => $('section[aria-label="Plugins"]');

/** Why this desktop does not say whether the keyboard or mouse is in use, or null when it does. Weston does not. */
const inputActivityProblem = () =>
  browser.execute(() => {
    const internals = (window as unknown as { __TAURI_INTERNALS__: { invoke: (cmd: string) => Promise<string | null> } })
      .__TAURI_INTERNALS__;
    return internals.invoke('input_activity_problem');
  });

describe('activity tracking', () => {
  before(signIn);

  it('is off, and says why where the desktop cannot do it', async () => {
    await openPrimaryView('Settings');
    await expect(plugin()).toBeExisting();
    await expect(plugin()).not.toBeSelected();

    const problem = await inputActivityProblem();
    if (!problem) return;
    await expect(textOnScreen(problem)).toBeDisplayed();
    await expect(plugin()).toBeDisabled();
  });

  it('records while the timer runs, in sight of the user, and sends it to the server', async function () {
    if (await inputActivityProblem()) return this.skip();
    await expect(plugin()).toBeEnabled();
    await plugin().click();
    await expect(textOnScreen('Nothing is recorded until you start the timer')).toBeDisplayed();
    await expect(recording()).not.toBeExisting();

    await openPrimaryView('Dashboard');
    const task = (await $$('[aria-label="Top tasks"] button[aria-label^="Open task #"]'))[0];
    const id = /#(\d+)/.exec((await task.getAttribute('aria-label')) ?? '')?.[1];
    await task.click();
    await $('button=Start timer').click();
    await expect(recording()).toHaveText(expect.stringContaining(`${SERVER_NAME}: Recording your activity on #${id}.`));

    // Seconds are what is measured, so a few have to pass.
    await browser.pause(3000);
    await $(`button[aria-label^="Stop the timer on #${id} "]`).click();
    await expect(recording()).not.toBeExisting();
    await openPrimaryView('Settings');
    await expect($(`//table[caption[contains(., "Activity tracking")]]//tr[td[.="#${id}"]][td[.="Sent"]]`)).toBeExisting();
  });
});
