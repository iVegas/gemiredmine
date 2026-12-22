// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHANNELS, REPOSITORY } from '../../release/channels.mjs';
import { feedUrls } from '../../release/windows-metadata.mjs';

// The end-to-end tests are spread over Dockerfiles, shell scripts, workflows and the WebdriverIO config. These checks
// keep the pieces in agreement; the tests themselves run against the built app (scripts/e2e/run.sh).
const ROOT = resolve(fileURLToPath(import.meta.url), '../../../..');
const read = (...parts: string[]) => readFileSync(join(ROOT, ...parts), 'utf8');

const DISTROS = ['ubuntu-22.04', 'fedora', 'arch'] as const;
const dockerfiles = Object.fromEntries(DISTROS.map(distro => [distro, read('docker', 'e2e', `${distro}.Dockerfile`)]));
const e2eWorkflow = read('.github', 'workflows', 'e2e.yml');
const checks = read('.github', 'workflows', 'checks.yml');
const runScript = read('scripts', 'e2e', 'run.sh');
const pinnedRust = /channel = "([^"]+)"/.exec(read('rust-toolchain.toml'))?.[1];

describe('the end-to-end setup', () => {
  it('gives weston the same seat module in every image, and loads it', () => {
    const source = /COPY <<'EOF' \/usr\/local\/src\/e2e-seat\.c\n([\s\S]*?)\nEOF\n/;
    const module = (dockerfile: string) => source.exec(dockerfile)?.[1];
    expect(module(dockerfiles['ubuntu-22.04'])).toContain('wet_module_init');
    for (const distro of DISTROS) expect(module(dockerfiles[distro]), distro).toBe(module(dockerfiles['ubuntu-22.04']));
    expect(read('scripts', 'e2e', 'in-container.sh')).toContain('--modules=/usr/local/lib/e2e/e2e-seat.so');
  });

  it('builds with the Rust release that rust-toolchain.toml pins', () => {
    expect(pinnedRust).toBeDefined();
    expect(/ARG RUST_VERSION=(\S+)/.exec(dockerfiles['ubuntu-22.04'])?.[1]).toBe(pinnedRust);
    expect([...e2eWorkflow.matchAll(/rustup toolchain install (\S+)/g)].map(match => match[1])).toEqual([pinnedRust]);
  });

  it('uses one tauri-driver release everywhere', () => {
    const versions = [
      ...DISTROS.map(distro => /ARG TAURI_DRIVER_VERSION=(\S+)/.exec(dockerfiles[distro])?.[1]),
      /cargo install tauri-driver --version (\S+)/.exec(e2eWorkflow)?.[1],
    ];
    expect(versions[0]).toMatch(/^\d+\.\d+\.\d+$/);
    expect(new Set(versions)).toEqual(new Set([versions[0]]));
  });

  it('names each image by the variable that run.sh reads', () => {
    const tags = execFileSync('bash', [join(ROOT, 'scripts/release/image-tags.sh'), 'e2e'], { encoding: 'utf8' });
    expect(tags.trim().split('\n')).toEqual([
      expect.stringMatching(/^E2E_IMAGE_UBUNTU_22_04=ghcr\.io\/ivegas\/gemiredmine-e2e-ubuntu-22\.04:[0-9a-f]{12}$/),
      expect.stringMatching(/^E2E_IMAGE_FEDORA=ghcr\.io\/ivegas\/gemiredmine-e2e-fedora:[0-9a-f]{12}$/),
      expect.stringMatching(/^E2E_IMAGE_ARCH=ghcr\.io\/ivegas\/gemiredmine-e2e-arch:[0-9a-f]{12}$/),
    ]);
    // run.sh turns the distro into the variable's name the same way.
    expect(runScript).toContain(`tr 'a-z.-' 'A-Z__'`);
  });

  it('runs every spec file, and only those that exist', () => {
    const config = read('e2e', 'wdio.conf.ts');
    const listed = [...config.matchAll(/'\.\/specs\/([\w-]+\.spec\.ts)'/g)].map(match => match[1]).sort();
    expect(listed).toEqual(readdirSync(join(ROOT, 'e2e', 'specs')).sort());
  });

  it('upgrades the published unstable package on Windows (gate G5)', () => {
    const script = read('scripts', 'e2e', 'windows-upgrade.ps1');
    const { appName, identifierSuffix } = CHANNELS.unstable;
    expect(script).toContain(`$name = 'com.gemiredmine.app${identifierSuffix}'`);
    expect(script).toContain(`$app = '${appName}'`);
    const { appInstallerUrl } = feedUrls({ channel: 'unstable', owner: REPOSITORY.owner, repo: REPOSITORY.name, appName });
    expect(script).toContain(`$feed = '${appInstallerUrl.slice(0, appInstallerUrl.lastIndexOf('/'))}'`);
    expect(e2eWorkflow.indexOf('scripts/e2e/windows-upgrade.ps1')).toBeGreaterThan(e2eWorkflow.indexOf('e2e/wdio.conf.ts'));
    expect(e2eWorkflow.indexOf('e2e/wdio.upgrade.conf.ts')).toBeGreaterThan(e2eWorkflow.indexOf('scripts/e2e/windows-upgrade.ps1'));
  });

  it('pins the WebdriverIO packages to one exact release', () => {
    const dev = JSON.parse(read('package.json')).devDependencies as Record<string, string>;
    const wdio = Object.entries(dev).filter(([name]) => name === 'webdriverio' || name.startsWith('@wdio/'));
    expect(wdio.length).toBeGreaterThanOrEqual(5);
    for (const [name, version] of wdio) expect(version, name).toBe(dev.webdriverio);
    expect(dev.webdriverio).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('runs one configuration on every pull request and the whole matrix in e2e.yml', () => {
    expect(checks).toContain('scripts/e2e/run.sh all ubuntu-22.04 weston');
    expect(e2eWorkflow).toContain('distro: [ubuntu-22.04, fedora, arch]');
    expect(e2eWorkflow).toContain('compositor: [weston, mutter]');
    expect(e2eWorkflow).toContain('runs-on: windows-latest');
    expect(read('.github', 'workflows', 'weekly-tests.yml')).toContain('uses: ./.github/workflows/e2e.yml');
    for (const distro of DISTROS) {
      expect(read('.github', 'workflows', 'build-images.yml')).toContain(`docker/e2e/${distro}.Dockerfile`);
    }
  });

  it('runs only npm scripts that package.json defines', () => {
    const scripts = JSON.parse(read('package.json')).scripts as Record<string, string>;
    for (const workflow of [e2eWorkflow, checks]) {
      for (const [, name] of workflow.matchAll(/npm run ([\w:-]+)/g)) expect(scripts, name).toHaveProperty(name);
    }
  });
});
