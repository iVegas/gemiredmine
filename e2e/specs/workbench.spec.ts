import { $, browser, expect } from '@wdio/globals';
import { openPrimaryView, signIn } from '../support/app.ts';

/** A place in the navigation of the Workbench theme. */
const place = (name: string) => $(`//nav[@aria-label="Main"]//button[starts-with(normalize-space(.), ${JSON.stringify(name)})]`);

describe('the Workbench layout', () => {
  before(signIn);

  it('is chosen in Settings', async () => {
    await openPrimaryView('Settings');
    await $('input[name="theme"][value="workbench"]').click();
    await expect(place('Day')).toBeDisplayed();
    await expect($('[role="tablist"]')).not.toBeExisting();
  });

  it('logs time on a task with one click, and removes it again', async () => {
    await place('Day').click();
    await expect($('h2=What did you work on?')).toBeDisplayed();
    // The mock has time on another task today, so the one logged here cannot be mistaken for it.
    await $('#day-tasks-heading').parentElement().$('input').setValue('Task 2');
    await $('button[aria-label="Log 1:00 on Task 2"]').click();
    const remove = $('button[aria-label="Remove the time on Task 2"]');
    await expect(remove).toBeDisplayed();

    await remove.click();
    await $('//li[contains(., "Remove this time?")]//button[normalize-space(.)="Remove"]').click();
    await expect(remove).not.toBeExisting();
  });

  it('shows the list and the task side by side, and changes the status in place', async () => {
    await place('My work').click();
    const row = $('//section[@aria-label="My tasks"]//button[.//span[normalize-space(.)="Task 3"]]');
    await row.click();
    await expect($('#task-3-heading')).toHaveText('Task 3');
    await expect(row).toBeDisplayed();

    const status = $('//section[@aria-label="Open task"]//label[starts-with(normalize-space(.), "Status")]//select');
    await expect(status.$('option=In progress')).toBeExisting();
    // The mock keeps the change when the spec is run again, so the new status is the one the task does not have.
    const next = (await status.getValue()) === '2' ? 'New' : 'In progress';
    await status.selectByVisibleText(next);
    await expect($(`p=The status is now ${next}.`)).toBeDisplayed();
  });

  it('is still there after a reload, and Plain is one click away', async () => {
    await browser.refresh();
    await expect(place('Day')).toBeDisplayed({ wait: 30_000 });
    await $('//button[normalize-space(.)="Settings"]').click();
    await $('input[name="theme"][value="plain"]').click();
    await expect($('[role="tablist"][aria-label="Views"]')).toBeDisplayed();
  });
});
