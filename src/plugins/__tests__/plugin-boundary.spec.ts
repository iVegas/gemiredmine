// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLUGINS } from '../../mainview/plugins';
import { isFeatureName } from '../../shared/server-features';

// A plugin reaches the app through its context alone (docs/plugins.md). The ones that come with the app keep to that
// too, so that the contract is enough for a plugin from outside.

const root = fileURLToPath(new URL('..', import.meta.url));
const contract = resolve(root, '../shared/plugins');
const slashes = (path: string) => path.split(sep).join('/');

const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .map(slashes)
  .filter((name) => name.endsWith('.ts') && !name.includes('__tests__/'));

describe('the plugins that come with the app', () => {
  it.each(files)('%s imports only the contract and its own files', (name) => {
    const own = join(root, name.split('/')[0]);
    const source = readFileSync(join(root, name), 'utf8');
    const imports = [...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(([, path]) => path);
    const outside = imports.filter((path) => {
      const target = resolve(dirname(join(root, name)), path);
      return !path.startsWith('.') || (target !== contract && relative(own, target).startsWith('..'));
    });

    expect(outside).toEqual([]);
  });

  it.each(files)('%s uses no global that goes around its context', (name) => {
    expect(readFileSync(join(root, name), 'utf8')).not.toMatch(/\b(fetch|localStorage|sessionStorage|indexedDB|document|window|globalThis|WebSocket)\b\s*[.(]/);
  });

  it('have ids and features that can be part of a key and of an address', () => {
    for (const { manifest } of PLUGINS) {
      expect(manifest.id).toMatch(/^[a-z][a-z0-9-]*$/);
      if (manifest.serverFeature) expect(isFeatureName(manifest.serverFeature.name)).toBe(true);
      for (const setting of manifest.settings) expect(setting.options.map(({ value }) => value)).toContain(setting.default);
    }
    expect(new Set(PLUGINS.map(({ manifest }) => manifest.id)).size).toBe(PLUGINS.length);
  });
});
