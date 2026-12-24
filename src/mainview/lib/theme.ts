import { writable } from 'svelte/store';

const SAVED_THEME = 'gemiredmine.theme';

/** The choice the last run left on this computer, or null when there is none or it cannot be read. */
function savedTheme(): string | null {
  try {
    return localStorage.getItem(SAVED_THEME);
  } catch {
    return null;
  }
}

/**
 * The id of the theme the user chose, or null while they have not chosen one. It can name a theme that this version does
 * not have, so read it through themeById (themes.ts), which then gives the Plain theme.
 */
export const themeId = writable<string | null>(savedTheme());

/** Switches the app to a theme, and keeps the choice on this computer. */
export function chooseTheme(id: string) {
  themeId.set(id);
  try {
    localStorage.setItem(SAVED_THEME, id);
  } catch {
    // Remembering the choice is a convenience. The app works without it.
  }
}
