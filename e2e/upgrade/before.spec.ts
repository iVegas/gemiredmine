import { browser, expect } from '@wdio/globals';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openAbout, previewSwitch, previewValue, signIn } from '../support/app.ts';
import { dataFolders, installedVersion, realDataFolder, runningExecutables } from '../support/windows-package.ts';
import { UPGRADE_MARKER } from './marker.ts';

// The first half of gate G5: a user of the published build signs in and turns the developer preview on.
describe('the published package', () => {
  it('runs from its feed', () => {
    const version = process.env.E2E_OLD_VERSION as string;
    expect(installedVersion()).toBe(version);
    for (const path of runningExecutables()) expect(path).toContain(`_${version}_`);
  });

  it('signs in', signIn);

  it('keeps a developer preview', async () => {
    await openAbout();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'false');
    await previewSwitch().click();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'true');
    await expect(previewValue('Folder')).toHaveText(dataFolders().named);

    // Turning the preview off writes the entry; the upgrade must find it on.
    await browser.execute((marker: string) => {
      window.dispatchEvent(new ErrorEvent('error', { message: marker }));
    }, UPGRADE_MARKER);
    await previewSwitch().click();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'false');
    const log = () => join(realDataFolder(), 'logs', 'diagnostics.jsonl');
    await browser.waitUntil(() => existsSync(log()) && readFileSync(log(), 'utf8').includes(UPGRADE_MARKER), {
      timeoutMsg: 'The entry was not written to diagnostics.jsonl',
    });
    await previewSwitch().click();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'true');
    console.log(`The packaged app's data is in ${realDataFolder()}`);
  });
});
