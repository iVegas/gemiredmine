// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LICENSES_FILE, ROOT, bundledPackages, cargoLockHash, packageDirOf, thirdPartyCheck } from '../third-party.mjs';

type Package = { name: string; version: string | null; license: string; texts: number[] };
const licenses = JSON.parse(readFileSync(LICENSES_FILE, 'utf8')) as { cargoLock: string; packages: Package[]; texts: string[] };

/** A bundle as Rollup hands it to a plugin, with one module of each package. */
const bundleOf = (...names: string[]) => ({
  'index.js': {
    type: 'chunk',
    modules: Object.fromEntries(names.map(name => [join(ROOT, 'node_modules', name, 'index.js'), { renderedLength: 10 }])),
  },
});

function check(file: string, bundle: object) {
  const errors: string[] = [];
  thirdPartyCheck({ file }).generateBundle.call({ error: (message: string) => errors.push(message) } as never, {}, bundle as never);
  return errors;
}

describe('the third-party licences', () => {
  it('are those of the crates in Cargo.lock; after a change of it, run `npm run licenses`', () => {
    expect(licenses.cargoLock).toBe(cargoLockHash());
  });

  it('give every package at least one licence text, and use every text', () => {
    for (const p of licenses.packages) {
      expect(p.license, p.name).toBeTruthy();
      expect(p.texts.length, p.name).toBeGreaterThan(0);
      for (const index of p.texts) expect(licenses.texts[index]?.length, p.name).toBeGreaterThan(0);
    }
    expect(new Set(licenses.packages.flatMap(p => p.texts)).size).toBe(licenses.texts.length);
  });

  it('leave no placeholder of the standard MIT text in place', () => {
    for (const text of licenses.texts) expect(text).not.toContain('<copyright holders>');
  });

  it('cover each platform, the web side and Rust itself', () => {
    const names = new Set(licenses.packages.map(p => p.name));
    for (const name of ['webkit2gtk', 'webview2-com', 'jni', 'svelte', 'tailwindcss', 'The Rust standard library']) {
      expect(names, name).toContain(name);
    }
    expect(names).not.toContain('gemiredmine');
  });
});

describe('the check in the build', () => {
  it('passes for the packages that are listed', () => {
    expect(check(LICENSES_FILE, bundleOf('svelte', '@tauri-apps/api'))).toEqual([]);
  });

  it('stops the build for a package, or a version of one, that is not', () => {
    const dir = mkdtempSync(join(tmpdir(), 'licenses-'));
    try {
      const file = join(dir, 'licenses.json');
      const packages = licenses.packages.map(p => (p.name === 'svelte' ? { ...p, version: '0.0.1' } : p));
      writeFileSync(file, JSON.stringify({ packages }));
      expect(check(file, bundleOf('svelte'))).toEqual([expect.stringMatching(/svelte@\d.*npm run licenses/)]);
      expect(check(LICENSES_FILE, bundleOf('vitest'))).toEqual([expect.stringContaining('vitest@')]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('counts only packages whose code is in the bundle', () => {
    const unused = { 'index.js': { type: 'chunk', modules: { [join(ROOT, 'node_modules', 'vitest', 'x.js')]: { renderedLength: 0 } } } };
    expect(bundledPackages(unused).map((p: { name: string }) => p.name)).toEqual(['tailwindcss']);
    expect(packageDirOf(join(ROOT, 'src', 'mainview', 'index.ts'))).toBeNull();
  });
});
