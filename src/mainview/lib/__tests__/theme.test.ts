import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { THEMES, themeById, themesFor } from '../../themes';

/** The module as a new start of the app loads it. */
async function freshStart() {
  vi.resetModules();
  return import('../theme');
}

describe('the chosen theme', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('is nothing until the user chooses, and is kept for the next start', async () => {
    const first = await freshStart();
    expect(get(first.themeId)).toBeNull();
    first.chooseTheme('plain');
    expect(get(first.themeId)).toBe('plain');

    const next = await freshStart();
    expect(get(next.themeId)).toBe('plain');
  });

  it('still changes when it cannot be kept', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    const { chooseTheme, themeId } = await freshStart();
    chooseTheme('plain');
    expect(get(themeId)).toBe('plain');
  });
});

describe('themesFor', () => {
  it('leaves the themes that are still being tried out of the stable version', () => {
    expect(themesFor('stable').map(({ id }) => id)).toEqual(['plain']);
    for (const channel of ['canary', 'unstable', 'dev'] as const) {
      expect(themesFor(channel).map(({ id }) => id)).toEqual(['plain', 'workbench', 'board']);
    }
  });
});

describe('themeById', () => {
  it('gives Plain when nothing was chosen or the chosen theme is gone', () => {
    expect(themeById(null).id).toBe('plain');
    expect(themeById('removed-theme').id).toBe('plain');
  });

  it('gives each theme by its own id', () => {
    for (const theme of THEMES) expect(themeById(theme.id)).toBe(theme);
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(THEMES.length);
  });
});
