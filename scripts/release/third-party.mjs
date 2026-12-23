// The third-party code that is built into the app: which packages, and the licence texts that have to ship with it.
//
// src/mainview/third-party-licenses.json holds the result, and the About screen shows it. It is committed, because the
// environments that build the app do not all have the sources of every platform's crates. write-third-party-licenses.mjs
// writes it. Two checks keep it complete: `thirdPartyCheck` stops a build that bundles an npm package it does not list,
// and a test compares it with Cargo.lock.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const LICENSES_FILE = join(ROOT, 'src', 'mainview', 'third-party-licenses.json');

/** Git may check the lock file out with Windows line endings, which must not change the hash. */
export function cargoLockHash(root = ROOT) {
  const text = readFileSync(join(root, 'src-tauri', 'Cargo.lock'), 'utf8').replaceAll('\r\n', '\n');
  return createHash('sha256').update(text).digest('hex');
}

/** Tailwind's base styles are in the stylesheet, which is not among the modules of a bundle. */
const STYLESHEET_PACKAGES = ['tailwindcss'];

/** The folder of the npm package a module comes from, or null for the app's own code. */
export function packageDirOf(moduleId) {
  const path = moduleId.replace(/^\0/, '').split('?')[0].replaceAll('\\', '/');
  const match = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(path);
  return match && existsSync(join(match[1], 'package.json')) ? match[1] : null;
}

/** The npm packages with code in a bundle, as `{ name, version, dir }`. Modules that were dropped as unused do not count. */
export function bundledPackages(bundle, root = ROOT) {
  const dirs = new Set(STYLESHEET_PACKAGES.map(name => join(root, 'node_modules', name)));
  for (const chunk of Object.values(bundle)) {
    if (chunk.type !== 'chunk') continue;
    for (const [id, module] of Object.entries(chunk.modules)) {
      const dir = module.renderedLength > 0 ? packageDirOf(id) : null;
      if (dir) dirs.add(dir);
    }
  }
  return [...dirs].map(dir => {
    const { name, version, license } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    return { name, version, license, dir };
  });
}

/** A Vite plugin that stops a build whose bundle has an npm package, or a version of it, that the file does not list. */
export function thirdPartyCheck({ file = LICENSES_FILE } = {}) {
  return {
    name: 'third-party-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      const listed = new Set(JSON.parse(readFileSync(file, 'utf8')).packages.map(p => `${p.name}@${p.version}`));
      const missing = bundledPackages(bundle).filter(p => !listed.has(`${p.name}@${p.version}`));
      if (missing.length > 0) {
        const names = missing.map(p => `${p.name}@${p.version}`).join(', ');
        this.error(`No licence text is recorded for ${names}. Run \`npm run licenses\` and commit the result.`);
      }
    },
  };
}

const LICENSE_FILE = /^(licen[sc]e|copying|copyright|notice|unlicense)/i;

/** The licence and notice files of a package, from its folder and a LICENSES folder in it. An SPDX file only names the licence. */
export function licenseFiles(dir) {
  const files = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (!LICENSE_FILE.test(name) || /\.(rs|js|ts|json|html|spdx)$/i.test(name)) continue;
    if (statSync(path).isDirectory()) files.push(...readdirSync(path).sort().map(inner => join(path, inner)));
    else files.push(path);
  }
  return files.filter(path => statSync(path).isFile());
}
