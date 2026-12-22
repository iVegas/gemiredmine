#!/usr/bin/env node
// Makes the pacman package of one channel from the executable that build-desktop.mjs built, checks it, and writes the
// release.json that the publish step reads. Runs in the Arch image (docker/e2e/arch.Dockerfile), which has makepkg:
// `scripts/e2e/run.sh package`.
//
// Inputs:  CHANNEL, GITHUB_RUN_NUMBER (unstable build number), GITHUB_SHA (optional), CARGO_TARGET_DIR (optional)
// Outputs: dist/arch/<channel>/ containing the package, its pointer copy (canary and unstable), SHA256SUMS-arch.txt
//          and release.json.
import { execFileSync } from 'node:child_process';
import { chmodSync, chownSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { archDesktopEntry, archPackageFileName, archPointerFileName, pkgbuild } from './arch-package.mjs';
import { findAppBinary } from './build-output.mjs';
import { deriveBuildInfo } from './channels.mjs';
import { sha256 } from './checksum.mjs';
import { POINTER_TAGS, tagFor } from './policy.mjs';
import { releaseMetadata } from './release-metadata.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/** makepkg refuses to run as root, which a container may be, so root hands it to `nobody`. */
function runMakepkg(dir) {
  const args = ['--force', '--nodeps', '--noconfirm'];
  const env = { ...process.env, PKGDEST: dir, BUILDDIR: dir, SRCDEST: dir, PKGEXT: '.pkg.tar.zst' };
  if (process.getuid() !== 0) {
    execFileSync('makepkg', args, { cwd: dir, env, stdio: 'inherit' });
    return;
  }
  const id = flag => Number(execFileSync('id', [flag, 'nobody'], { encoding: 'utf8' }));
  const [uid, gid] = [id('-u'), id('-g')];
  for (const path of [dir, ...readdirSync(dir).map(name => join(dir, name))]) chownSync(path, uid, gid);
  execFileSync('makepkg', args, { cwd: dir, env: { ...env, HOME: dir }, stdio: 'inherit', uid, gid });
}

/**
 * Stops on what namcap calls an error, such as a library whose package is not among the dependencies. One is let
 * through: Arch asks for the licence's text in the package, and the repository has no licence file to put there.
 */
function check(packagePath) {
  const report = execFileSync('namcap', [packagePath], { encoding: 'utf8' });
  process.stdout.write(report);
  const errors = report.split('\n').filter(line => / E: /.test(line) && !line.includes('require license files'));
  if (errors.length > 0) throw new Error(`namcap found errors in the package:\n${errors.join('\n')}`);
}

export function packageArch({ env = process.env, root = ROOT } = {}) {
  const channel = env.CHANNEL;
  if (!channel) throw new Error('Set CHANNEL to stable, canary, unstable or dev.');

  const { version, license } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const commitSha = env.GITHUB_SHA || 'unknown';
  const info = deriveBuildInfo({
    packageVersion: version,
    channel,
    platform: 'linux',
    buildNumber: Number(env.GITHUB_RUN_NUMBER || 0),
    commit: commitSha === 'unknown' ? 'unknown' : commitSha.slice(0, 7),
    buildDate: env.BUILD_DATE || new Date().toISOString(),
  });
  const binary = findAppBinary(root, info.appName, 'linux', env);

  const outDir = join(root, 'dist', 'arch', channel);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const packageName = archPackageFileName(info);
  const packagePath = join(outDir, packageName);
  const work = mkdtempSync(join(tmpdir(), 'gemiredmine-arch-'));
  try {
    copyFileSync(binary, join(work, info.appName));
    chmodSync(join(work, info.appName), 0o755);
    copyFileSync(join(root, 'assets', 'icons', `${channel}.png`), join(work, `${info.appName}.png`));
    writeFileSync(join(work, `${info.appName}.desktop`), archDesktopEntry(info));
    writeFileSync(join(work, 'PKGBUILD'), pkgbuild(info, { license }));
    runMakepkg(work);
    copyFileSync(join(work, packageName), packagePath);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  check(packagePath);

  const assets = [{ name: packageName, path: packagePath, pointer: false }];
  const pointerTag = POINTER_TAGS[channel] ?? null;
  if (pointerTag) {
    const name = archPointerFileName(info);
    copyFileSync(packagePath, join(outDir, name));
    assets.push({ name, path: join(outDir, name), pointer: true });
  }
  const sums = assets.map(asset => `${sha256(asset.path)}  ${asset.name}`).join('\n');
  writeFileSync(join(outDir, 'SHA256SUMS-arch.txt'), `${sums}\n`);
  assets.push({ name: 'SHA256SUMS-arch.txt', pointer: false });

  const metadata = releaseMetadata({
    channel,
    platform: 'arch',
    version: info.version,
    commit: info.commit,
    commitSha,
    // dev builds have no release, so no tag either.
    tag: channel === 'dev' ? null : tagFor(channel, info.version),
    pointerTag,
    assets: assets.map(({ name, pointer }) => ({ name, pointer })),
  });
  writeFileSync(join(outDir, 'release.json'), `${JSON.stringify(metadata, null, 2)}\n`);
  return { outDir, packagePath, metadata };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { packagePath } = packageArch();
  console.log(`Packaged ${packagePath}`);
}
