import { describe, expect, it } from 'vitest';
import { pluginChoicesFrom, pluginSettingValues, type PluginManifest } from '../plugins';
import { isFeatureName, serverFeaturesFrom } from '../server-features';

describe('the choices as they were stored', () => {
  it('leave a plugin off when they cannot be read', () => {
    expect(pluginChoicesFrom(undefined)).toEqual({});
    expect(pluginChoicesFrom({ a: 'on', b: { s: true }, c: { s: { enabled: 'yes', settings: { x: 1, y: '2' } } } })).toEqual({
      c: { s: { enabled: false, settings: { x: 1 } } },
    });
  });

  it('give a plugin its default for a value that is not an option', () => {
    const manifest = { settings: [{ key: 'x', label: '', options: [{ value: 1, label: '' }, { value: 2, label: '' }], default: 1 }] } as unknown as PluginManifest;

    expect(pluginSettingValues(manifest, { enabled: true, settings: { x: 2 } })).toEqual({ x: 2 });
    expect(pluginSettingValues(manifest, { enabled: true, settings: { x: 3 } })).toEqual({ x: 1 });
    expect(pluginSettingValues(manifest, undefined)).toEqual({ x: 1 });
  });
});

describe('the features a server lists', () => {
  it('are read as available only when the server says so', () => {
    expect(
      serverFeaturesFrom({ features: { a: { version: 1, available: true }, b: { version: 2, available: 'yes', reason: 'No seat' }, 'B-c': { version: 1 }, d: null } })
    ).toEqual({ a: { version: 1, available: true, reason: null }, b: { version: 2, available: false, reason: 'No seat' } });
  });

  it('are refused when the answer is something else', () => {
    for (const answer of [undefined, null, '<html>', {}, { features: [] }]) expect(() => serverFeaturesFrom(answer)).toThrow();
  });

  it('have names that cannot leave their address', () => {
    expect(['activity_tracking', 'segments'].every(isFeatureName)).toBe(true);
    for (const name of ['', '..', 'a/b', 'a.json', 'a?b', 'A', '../issues']) expect(isFeatureName(name)).toBe(false);
  });
});
