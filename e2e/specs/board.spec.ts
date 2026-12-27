import { $, browser, expect } from '@wdio/globals';
import { openPrimaryView, signIn } from '../support/app.ts';

/** A column of the board, or the strip that stands for a status without a task. */
const column = (status: string) => $(`section[aria-label="${status}"]`);
/** A task's card, in one column. */
const cardIn = (status: string, title: string) => column(status).$(`.//li//button[normalize-space(.)=${JSON.stringify(title)}]`);
const nowIn = (title: string, status: string) => $(`span=“${title}” is now ${status}.`);
/** Narrows the board down. WebDriver drags only what is on screen, and these tasks are then near the top of their column. */
const find = (text: string) => $('input[aria-label="Find a task"]').setValue(text);

describe('the Board layout', () => {
  before(signIn);

  it('is chosen in Settings', async () => {
    await openPrimaryView('Settings');
    await $('input[name="theme"][value="board"]').click();
    await $('//nav[@aria-label="Main"]//button[normalize-space(.)="Board"]').click();
    await expect($('p*=130 open tasks')).toBeDisplayed();
    await expect($('[role="tablist"]')).not.toBeExisting();
  });

  it('moves a card that is dragged to another column, and back', async () => {
    await find('Task 2');
    await expect(cardIn('New', 'Task 2')).toBeDisplayed();
    await cardIn('New', 'Task 2').dragAndDrop(column('Resolved'));
    await expect(nowIn('Task 2', 'Resolved')).toBeDisplayed();
    await expect(cardIn('Resolved', 'Task 2')).toBeDisplayed();
    // The end of a drag is not a click on the card.
    await expect($('section[aria-label="Open task"]')).not.toBeDisplayed();

    await cardIn('Resolved', 'Task 2').dragAndDrop(column('New'));
    await expect(nowIn('Task 2', 'New')).toBeDisplayed();
    await expect(cardIn('New', 'Task 2')).toBeDisplayed();
  });

  it('closes a task with its button, and brings it back with Undo', async () => {
    await find('Task 7');
    await $('button[aria-label="Move Task 7"]').click();
    await $('//div[@aria-label="Move Task 7 to"]//button[starts-with(normalize-space(.), "Closed")]').click();
    await expect(nowIn('Task 7', 'Closed')).toBeDisplayed();
    await expect(cardIn('New', 'Task 7')).not.toBeExisting();
    await $('button=Undo').click();
    await expect(cardIn('New', 'Task 7')).toBeDisplayed();
  });

  it('puts a card back when Redmine refuses the change', async () => {
    // The mock lets nobody change every fourth task.
    await find('Task 8');
    await $('button[aria-label="Move Task 8"]').click();
    await $('//div[@aria-label="Move Task 8 to"]//button[normalize-space(.)="In progress"]').click();
    await expect($('p[role="alert"]*=“Task 8” was not moved')).toBeDisplayed();
    await expect(cardIn('New', 'Task 8')).toBeDisplayed();
  });

  it('opens a task beside the board', async () => {
    await find('Task 9');
    await cardIn('New', 'Task 9').click();
    await expect($('#task-9-heading')).toHaveText('Task 9');
    await expect(cardIn('New', 'Task 9')).toBeDisplayed();
    await $('section[aria-label="Open task"]').$('button=Close').click();
    await expect($('#task-9-heading')).not.toBeDisplayed();
  });

  it('is still there after a reload, and Plain is one click away', async () => {
    await browser.refresh();
    await expect(column('New')).toBeDisplayed({ wait: 30_000 });
    await $('//nav[@aria-label="Main"]//button[normalize-space(.)="Settings"]').click();
    await $('input[name="theme"][value="plain"]').click();
    await expect($('[role="tablist"][aria-label="Views"]')).toBeDisplayed();
  });
});
