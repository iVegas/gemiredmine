import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  archDesktopEntry,
  archPackageFileName,
  archPackageName,
  archPointerFileName,
  archVersion,
  pkgbuild,
} from '../arch-package.mjs';
import { CHANNELS, deriveBuildInfo } from '../channels.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..');
const read = (...parts: string[]) => readFileSync(join(ROOT, ...parts), 'utf8');

const infoFor = (channel: string) =>
  deriveBuildInfo({
    packageVersion: channel === 'canary' ? '1.0.0-rc.3' : '1.0.0',
    channel,
    buildNumber: 42,
    buildDate: '2026-12-22T00:00:00.000Z',
  });

describe('the pacman package', () => {
  it('gives pacman a version without a hyphen, which it does not allow', () => {
    // vercmp in the Arch image orders these as 1.0.0rc1 < 1.0.0rc10 < 1.0.0 and 1.0.0unstable9 < 1.0.0unstable48.
    expect(archVersion('1.0.0')).toBe('1.0.0');
    expect(archVersion('1.0.0-rc.10')).toBe('1.0.0rc10');
    expect(archVersion('1.0.0-unstable.48')).toBe('1.0.0unstable48');
    expect(archVersion('1.0.0-some-thing')).not.toContain('-');
  });

  it('is a package of its own for each channel, so channels install side by side', () => {
    const channels = Object.keys(CHANNELS);
    const names = channels.map(channel => archPackageName(infoFor(channel)));
    expect(new Set(names).size).toBe(channels.length);
    for (const name of names) expect(name).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(archPackageName(infoFor('stable'))).toBe('gemiredmine');
  });

  it('installs no file that another channel installs', () => {
    const installed = (channel: string) => [...pkgbuild(infoFor(channel), { license: 'MIT' }).matchAll(/"\$pkgdir(\/[^"]+)"/g)].map(m => m[1]);
    const all = Object.keys(CHANNELS).flatMap(installed);
    expect(all).toHaveLength(Object.keys(CHANNELS).length * 4);
    expect(new Set(all).size).toBe(all.length);
  });

  it('names its files by version, and the pointer copy without one', () => {
    expect(archPackageFileName(infoFor('unstable'))).toBe('gemiredmine-unstable-1.0.0unstable42-1-x86_64.pkg.tar.zst');
    expect(archPointerFileName(infoFor('unstable'))).toBe('gemiredmine-unstable-x86_64.pkg.tar.zst');
  });

  it('writes a PKGBUILD for the channel', () => {
    const text = pkgbuild(infoFor('canary'), { license: 'MIT' });
    expect(text).toContain('pkgname=gemiredmine-canary\npkgver=1.0.0rc3\n');
    expect(text).toContain("pkgdesc='Redmine client (canary channel)'");
    expect(text).toContain("license=('MIT')");
    expect(text).toContain("'webkit2gtk-4.1'");
    // The apostrophe in an optional dependency must not end the shell string.
    expect(text).toContain(`assistant'\\''s`);
  });

  it('names the desktop entry and the icon like the window, whose app id is the executable', () => {
    const text = pkgbuild(infoFor('unstable'), { license: 'MIT' });
    expect(text).toContain('/usr/share/applications/Gemiredmine-Unstable.desktop');
    expect(archDesktopEntry(infoFor('unstable'))).toContain('Exec=Gemiredmine-Unstable\nIcon=Gemiredmine-Unstable\n');
  });
});

describe('the licence', () => {
  it('is the same in the licence file, the packages and the About screen', () => {
    const { license } = JSON.parse(read('package.json'));
    expect(license).toBe('MIT');
    expect(read('LICENSE')).toMatch(/^MIT License\n/);
    expect(JSON.parse(read('package-lock.json')).packages[''].license).toBe(license);
    expect(read('src-tauri', 'Cargo.toml')).toContain(`license = "${license}"`);
    expect(read('src-tauri', 'plugins', 'credential-vault', 'Cargo.toml')).toContain(`license = "${license}"`);
    expect(read('src', 'mainview', 'AboutView.svelte')).toContain(`Released under the ${license} licence`);
  });
});

describe('the Arch workflow', () => {
  it('packages the build of the Ubuntu 22.04 image, not one made on Arch', () => {
    const workflow = read('.github', 'workflows', 'build-arch.yml');
    expect(workflow.indexOf('scripts/e2e/run.sh build')).toBeGreaterThan(0);
    expect(workflow.indexOf('scripts/e2e/run.sh package')).toBeGreaterThan(workflow.indexOf('scripts/e2e/run.sh build'));
  });

  for (const channel of ['unstable', 'canary', 'stable']) {
    it(`is part of the ${channel} release`, () => {
      const workflow = read('.github', 'workflows', `${channel}.yml`);
      expect(workflow).toContain('uses: ./.github/workflows/build-arch.yml');
      expect(workflow).toMatch(/needs: \[build-linux, build-arch, /);
      expect(workflow).toContain(`--dir dist/arch/${channel}`);
    });
  }
});
