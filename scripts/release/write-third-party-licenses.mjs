#!/usr/bin/env node
// Writes src/mainview/third-party-licenses.json, the licence texts of the code that is built into the app (see
// third-party.mjs). Run it with `npm run licenses` after a change of dependencies, and commit the result. It needs
// Cargo, and network access when the crates are not downloaded yet.
//
// Listed are the crates that the desktop and Android builds link, the npm packages that Vite bundles, and what neither
// names: Rust's own library, the WebView2 loader and the Android libraries. Crates that only run during the build are
// left out where Cargo can tell.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { LICENSES_FILE, ROOT, bundledPackages, cargoLockHash, licenseFiles } from './third-party.mjs';

/** The Rust targets of the releases. */
const TARGETS = ['x86_64-unknown-linux-gnu', 'x86_64-pc-windows-msvc', 'aarch64-linux-android'];

/** Packages that ship no licence file, and the package of the same project or licence whose files are used instead. */
const SAME_LICENSE_AS = {
  'alloc-stdlib': 'alloc-no-stdlib', // the same repository
  selectors: 'cssparser', // the Mozilla Public License, whose text names no author
};

const readText = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n').replace(/[ \t]+$/gm, '').trim();
const template = name => readText(join(ROOT, 'scripts', 'release', 'licenses', name));
const mitText = holder => template('MIT.txt').replace('<copyright holders>', holder);

function cargo(args) {
  const manifest = join(ROOT, 'src-tauri', 'Cargo.toml');
  return execFileSync('cargo', [args[0], '--locked', '--manifest-path', manifest, ...args.slice(1)], {
    encoding: 'utf8',
    maxBuffer: 1 << 30,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
}

const { packages: metadata } = JSON.parse(cargo(['metadata', '--format-version', '1']));
const crateFiles = name => {
  const found = metadata.find(p => p.name === name && licenseFiles(dirname(p.manifest_path)).length > 0);
  if (!found) throw new Error(`No crate ${name} with a licence file. Update the fallbacks in write-third-party-licenses.mjs.`);
  return licenseFiles(dirname(found.manifest_path));
};
const crateTexts = (name, pattern = /./) => crateFiles(name).filter(path => pattern.test(path)).map(readText);

/** The texts of a package: its own files, or those of a sibling, or the standard MIT text with the authors it names. */
function textsFor({ name, license, dir, authors = [] }) {
  const own = licenseFiles(dir);
  if (own.length > 0) return own.map(readText);
  if (SAME_LICENSE_AS[name]) return crateTexts(SAME_LICENSE_AS[name]);
  // The npm half of a Tauri plugin has its licence texts in the Rust half.
  const plugin = /^@tauri-apps\/(plugin-.+)$/.exec(name);
  if (plugin) return crateTexts(`tauri-${plugin[1]}`);
  if (/\bMIT\b/.test(license ?? '')) {
    const holders = authors.map(author => author.replace(/\s*<[^>]*>/, '')).join(', ');
    return [mitText(holders || `the authors of ${name}`)];
  }
  throw new Error(`${name} (${license}) has no licence file. Add a fallback to write-third-party-licenses.mjs.`);
}

const webUrl = repository => {
  const url = typeof repository === 'string' ? repository : repository?.url;
  return url?.replace(/^git\+/, '').replace(/\.git$/, '') ?? null;
};

function crates() {
  const linked = new Set();
  for (const target of TARGETS) {
    const args = ['tree', '-e', 'normal,no-proc-macro', '--target', target, '--features', 'devtools', '--prefix', 'none', '-f', '{p}'];
    for (const [, name, version] of cargo(args).matchAll(/^(\S+) v(\S+)/gm)) linked.add(`${name}@${version}`);
  }
  // `source` is null for the app's own crates.
  return metadata
    .filter(p => p.source && linked.has(`${p.name}@${p.version}`))
    .map(p => ({
      name: p.name,
      version: p.version,
      license: p.license,
      url: webUrl(p.repository),
      texts: textsFor({ ...p, dir: dirname(p.manifest_path) }),
    }));
}

async function npmPackages() {
  process.env.SKIP_LICENSE_CHECK = '1';
  const output = await build({ configFile: join(ROOT, 'vite.config.ts'), logLevel: 'error', build: { write: false } });
  const bundle = Object.fromEntries([output].flat().flatMap(result => result.output).map(file => [file.fileName, file]));
  return bundledPackages(bundle).map(({ dir, ...p }) => {
    const { repository } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    return { ...p, url: webUrl(repository), texts: textsFor({ ...p, dir }) };
  });
}

function others() {
  const apache = crateTexts('tauri', /apache/i);
  return [
    {
      name: 'The Rust standard library',
      version: /channel = "([^"]+)"/.exec(readFileSync(join(ROOT, 'rust-toolchain.toml'), 'utf8'))[1],
      license: 'MIT OR Apache-2.0, with parts under Unicode-3.0',
      url: 'https://github.com/rust-lang/rust',
      texts: [mitText('The Rust Project Developers'), ...apache, ...crateTexts('unicode-ident', /unicode/i)],
    },
    {
      name: 'Microsoft Edge WebView2 loader (Windows)',
      version: null,
      license: 'BSD-3-Clause',
      url: 'https://www.nuget.org/packages/Microsoft.Web.WebView2',
      texts: [template('WebView2.txt')],
    },
    {
      name: 'AndroidX, Material Components and the Kotlin libraries (Android)',
      version: null,
      license: 'Apache-2.0',
      url: 'https://developer.android.com/jetpack/androidx',
      texts: apache,
    },
  ];
}

const byName = (a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0);
const found = [...others(), ...[...crates(), ...(await npmPackages())].sort(byName)];

// Many packages carry the same text, so each text is kept once, whatever its line breaks are.
const texts = [];
const indexes = new Map();
const packages = found.map(p => {
  const own = p.texts.map(text => {
    const key = text.replace(/\s+/g, ' ');
    if (!indexes.has(key)) indexes.set(key, texts.push(text) - 1);
    return indexes.get(key);
  });
  return { ...p, texts: [...new Set(own)] };
});

const lines = list => list.map(item => `    ${JSON.stringify(item)}`).join(',\n');
writeFileSync(
  LICENSES_FILE,
  `{\n  "cargoLock": ${JSON.stringify(cargoLockHash())},\n  "packages": [\n${lines(packages)}\n  ],\n  "texts": [\n${lines(texts)}\n  ]\n}\n`
);
console.log(`Wrote ${packages.length} packages and ${texts.length} licence texts to ${LICENSES_FILE}`);
