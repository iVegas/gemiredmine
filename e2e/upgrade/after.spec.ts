import { $, expect } from '@wdio/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectDashboard, openAbout, previewSwitch, previewValue } from '../support/app.ts';
import { installedVersion, realDataFolder, runningExecutables } from '../support/windows-package.ts';
import { UPGRADE_MARKER } from './marker.ts';

// The second half of gate G5: wdio.upgrade.conf.ts has installed this build over the published one and started it.
describe('this build, installed over the published one', () => {
  it('replaces it', () => {
    const version = process.env.E2E_NEW_VERSION as string;
    expect(installedVersion()).toBe(version);
    const running = runningExecutables();
    expect(running.length).toBeGreaterThan(0);
    for (const path of running) expect(path).toContain(`_${version}_`);
  });

  it('is still signed in', async () => {
    // The server comes from the database and its key from Windows Credential Manager.
    await expectDashboard();
    await expect($('#login-password')).not.toBeExisting();
  });

  it('keeps the developer preview and its log', async () => {
    await openAbout();
    await expect(previewSwitch()).toHaveAttribute('aria-checked', 'true');
    // The path that File Explorer opens, not the one that Windows redirects.
    await expect(previewValue('Folder')).toHaveText(realDataFolder());
    expect(readFileSync(join(realDataFolder(), 'logs', 'diagnostics.jsonl'), 'utf8')).toContain(UPGRADE_MARKER);
  });
});
