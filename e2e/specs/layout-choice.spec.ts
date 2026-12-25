import { $, browser, expect } from '@wdio/globals';
import { addServer, expectDashboard, layoutQuestion } from '../support/app.ts';

const workbench = () => $('//nav[@aria-label="Main"]//button[starts-with(normalize-space(.), "Day")]');
const note = () => $('section[aria-label="New layout"]');

describe('the choice of a layout', () => {
  it('comes first at a first start, and is kept', async () => {
    await expect(layoutQuestion()).toBeDisplayed();
    await expect($('input[name="theme"][value="plain"]')).toBeSelected();
    await $('input[name="theme"][value="workbench"]').click();
    await $('button=Continue').click();
    await expect($('h1=Welcome to Gemiredmine')).toBeDisplayed();
    await addServer();
    await expect(workbench()).toBeDisplayed({ wait: 30_000 });

    await browser.reloadSession();
    await expect(workbench()).toBeDisplayed({ wait: 30_000 });
  });

  it('is offered once to a user who had the app before, and who stays on Plain', async () => {
    // Such a user has servers and no saved choice.
    await browser.execute(() => localStorage.removeItem('gemiredmine.theme'));
    await browser.refresh();
    await expectDashboard();
    await expect(note()).toBeDisplayed();
    await $('button=Keep Plain').click();
    await expect(note()).not.toBeExisting();

    await browser.refresh();
    await expectDashboard();
    await expect(note()).not.toBeExisting();
  });
});
