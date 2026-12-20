import { browser, $, expect } from '@wdio/globals';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { signIn, textOnScreen } from '../support/app.ts';
import { electrobunFolder, REPORT_COUNT } from '../support/electrobun-folder.ts';
import { appDataDirFor } from '../support/env.ts';

// Gate G6: the folder an Electrobun build left behind is the Tauri build's own. wdio.conf.ts writes it
// (support/electrobun-folder.ts) where the app looks for it by default, before the app starts.

const folder = appDataDirFor('data-continuity.spec.ts');
const left = electrobunFolder();
const MARKER = 'e2e data continuity marker';

const log = (name: string) => readFileSync(join(folder, 'logs', name), 'utf8');

/** As the preview panel shows a size (formatBytes in src/mainview/components/DeveloperPreview.svelte). */
function shownSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

/** A value of the preview panel's list, by its label. */
function previewValue(label: string) {
  return $(`//dl/dt[normalize-space(.)=${JSON.stringify(label)}]/following-sibling::dd[1]`);
}

const previewSwitch = () => $('button[role="switch"][aria-labelledby="dev-preview-heading"]');

async function openAbout() {
  await $('button[aria-controls="user-menu-panel"]').click();
  await $('//div[@id="user-menu-panel"]//button[normalize-space(.)="About"]').click();
  await expect($('#dev-preview-heading')).toBeDisplayed();
}

describe('a data folder from the Electrobun era', () => {
  before(signIn);

  it('keeps the developer preview on, in the same folder', async () => {
    await openAbout();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'true');
    await expect(previewValue('Folder')).toHaveText(folder);
  });

  it('counts the logs that it left', async () => {
    const bytes = Object.values(left.logs).reduce((total, text) => total + Buffer.byteLength(text), 0);
    await expect(previewValue('Stored log')).toHaveText(shownSize(bytes));
  });

  it('rotates those logs when it writes the next entry', async () => {
    // An uncaught error in the webview is recorded (src/mainview/lib/diagnostics.ts); turning the preview off writes it.
    // Sent directly: WebView2 can hide the message of an error thrown by WebDriver's script ("Script error.").
    await browser.execute((marker: string) => {
      window.dispatchEvent(new ErrorEvent('error', { message: marker }));
    }, MARKER);
    await previewSwitch().click();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'false');

    await browser.waitUntil(() => log('diagnostics.jsonl').includes(MARKER), {
      timeoutMsg: 'The new entry was not written to diagnostics.jsonl',
    });
    expect(log('diagnostics.1.jsonl')).toBe(left.logs['diagnostics.jsonl']);
    expect(log('diagnostics.2.jsonl')).toBe(left.logs['diagnostics.1.jsonl']);
    expect(readdirSync(join(folder, 'logs')).sort()).toEqual([
      'diagnostics.1.jsonl',
      'diagnostics.2.jsonl',
      'diagnostics.jsonl',
    ]);
  });

  it('leaves the feedback reports as they were', () => {
    const reports = readdirSync(join(folder, 'feedback')).sort();
    expect(reports).toHaveLength(REPORT_COUNT);
    expect(reports).toEqual(Object.keys(left.reports).sort());
    for (const name of reports) expect(readFileSync(join(folder, 'feedback', name), 'utf8')).toBe(left.reports[name]);
  });

  it('remembers the setting across a restart', async () => {
    await previewSwitch().click();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'true');
    await browser.reloadSession();
    await expect(textOnScreen('Your work on')).toBeDisplayed({ wait: 30_000 });
    await openAbout();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'true');
  });
});
