import { browser, expect } from '@wdio/globals';
import { openPrimaryView, signIn, tabTitles, windowLabels } from '../support/app.ts';

// Tauri lets WebDriver drive the main window only (wry hands the automation session the first webview), so these
// tests act in the main window and read the other windows' labels from Tauri. Two gestures are dispatched as events,
// because WebDriver cannot make them: the pointer leaving the window with a tab (it cannot move outside the
// viewport), and a tab dropped from the view window onto the main window's tabs (a drag between two windows). What
// happens after each event is the app's real code and real windows.

/** Drags a tab out of the main window, as the pointer leaving the window would. */
async function dragTabOut(title: string) {
  await browser.execute((title: string) => {
    const tab = [...document.querySelectorAll<HTMLElement>('[role="tablist"][aria-label="Views"] [role="tab"]')].find(
      element => element.querySelector('span:not([aria-hidden])')?.textContent?.trim() === title,
    );
    if (!tab) throw new Error(`No tab called ${title}`);
    const box = tab.getBoundingClientRect();
    const at = (type: string, x: number, y: number, target: EventTarget) =>
      target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, isPrimary: true, clientX: x, clientY: y }),
      );
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    at('pointerdown', x, y, tab);
    at('pointermove', x + 20, y + 20, window);
    at('pointermove', -40, y, window);
    at('pointerup', -40, y, window);
  }, title);
}

/** Drops a view's tab on the main window's tab strip, as a drag from the view's window would. */
async function dropTabOnStrip(view: string) {
  await browser.execute((view: string) => {
    const strip = document.querySelector('[role="tablist"][aria-label="Views"]');
    if (!strip) throw new Error('No tab strip');
    const box = strip.getBoundingClientRect();
    const data = new DataTransfer();
    data.setData('application/x-gemiredmine-view', view);
    const init = { bubbles: true, cancelable: true, dataTransfer: data, clientX: box.right - 4, clientY: box.top + 4 };
    strip.dispatchEvent(new DragEvent('dragover', init));
    strip.dispatchEvent(new DragEvent('drop', init));
  }, view);
}

describe('a tab in a window of its own', () => {
  before(signIn);

  it('opens the to-do list in a window of its own when its tab leaves the main window', async () => {
    await openPrimaryView('To-do');
    await browser.waitUntil(async () => (await tabTitles()).includes('To-do'));
    await dragTabOut('To-do');
    await browser.waitUntil(async () => (await windowLabels()).includes('view-todo'), {
      timeoutMsg: 'No window for the to-do list',
    });
    expect(await tabTitles()).not.toContain('To-do');
  });

  it('puts the view back in a tab, and closes its window, when the tab is dropped on the main window', async () => {
    await dropTabOnStrip('todo');
    await browser.waitUntil(async () => !(await windowLabels()).includes('view-todo'), {
      timeoutMsg: 'The to-do window is still open',
    });
    expect(await tabTitles()).toContain('To-do');
    expect(await windowLabels()).toEqual(['main']);
  });
});
