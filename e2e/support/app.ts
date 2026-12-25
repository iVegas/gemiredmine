import { browser, $, expect } from '@wdio/globals';
import { MOCK_URL } from './env.ts';

export const SERVER_NAME = 'Mock Redmine';

/** An element whose own text contains `text`. (`*=text` would match the page's root, whose text contains everything.) */
export function textOnScreen(text: string) {
  return $(`//*[text()[contains(., ${JSON.stringify(text)})]]`);
}

/** Opens one of the views in the navigation bar (Dashboard, Calendar, To-do, Settings). */
export async function openPrimaryView(name: string) {
  await $(
    `//nav[@aria-label="Views of the app"]//*[self::button or self::a][normalize-space(.)=${JSON.stringify(name)}]`,
  ).click();
}

/** The question that a first start begins with, in the channels that have more than one layout. */
export const layoutQuestion = () => $('h1=Choose a layout');

/**
 * The welcome screen, which a first start shows. Answers the question about the layout with Plain when it comes first:
 * the upgrade test also signs in to a published build, which may not ask it.
 */
export async function expectWelcome() {
  await expect($('//h1[.="Choose a layout" or .="Welcome to Gemiredmine"]')).toBeDisplayed();
  if (await layoutQuestion().isExisting()) await $('button=Continue').click();
  await expect($('h1=Welcome to Gemiredmine')).toBeDisplayed();
}

/** Fills in the form that adds a server, and submits it. */
export async function addServer({ url = MOCK_URL, remember = true } = {}) {
  await $('#name').setValue(SERVER_NAME);
  await $('#url').setValue(url);
  await $('#username').setValue('alice');
  await $('#password').setValue('secret');
  const box = $('#remember');
  if ((await box.isSelected()) !== remember) await box.click();
  await $('button[type="submit"]').click();
}

/** Waits for the dashboard of the mock server, signed in. */
export async function expectDashboard() {
  await expect($('h2=Dashboard')).toBeDisplayed();
  await expect(textOnScreen(`Your work on ${SERVER_NAME}`)).toBeDisplayed();
  // The mock assigns 130 open tasks to alice.
  await expect(textOnScreen('130 open tasks assigned to you')).toBeDisplayed({ wait: 30_000 });
}

/** Adds the mock server on a first start and waits for its dashboard. */
export async function signIn() {
  await expectWelcome();
  await addServer();
  await expectDashboard();
}

/** The labels of the app's windows, from Tauri itself. Only the main window can be driven; this sees all of them. */
export async function windowLabels(): Promise<string[]> {
  const labels = await browser.execute(() => {
    const internals = (window as unknown as { __TAURI_INTERNALS__: { invoke: (cmd: string) => Promise<string[]> } })
      .__TAURI_INTERNALS__;
    return internals.invoke('plugin:window|get_all_windows');
  });
  return [...labels].sort();
}

/** The titles of the tabs in the main window, in order. */
export async function tabTitles(): Promise<string[]> {
  return browser.execute(() =>
    [...document.querySelectorAll('[role="tablist"][aria-label="Views"] [role="tab"]')].map(tab => {
      // What a screen reader reads: the title, without the pin icon and the close control (both aria-hidden).
      const copy = tab.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove());
      return copy.textContent?.trim() ?? '';
    }),
  );
}

/** A value of the preview panel's list, by its label. */
export function previewValue(label: string) {
  return $(`//dl/dt[normalize-space(.)=${JSON.stringify(label)}]/following-sibling::dd[1]`);
}

/** The switch that turns the developer preview on and off. */
export const previewSwitch = () => $('button[role="switch"][aria-labelledby="dev-preview-heading"]');

/** Opens About, which holds the developer preview, from the user menu. */
export async function openAbout() {
  await $('button[aria-controls="user-menu-panel"]').click();
  await $('//div[@id="user-menu-panel"]//button[normalize-space(.)="About"]').click();
  await expect($('#dev-preview-heading')).toBeDisplayed();
}
