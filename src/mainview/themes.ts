import type { Component } from 'svelte';
import PlainLayout from './PlainLayout.svelte';
import type { ViewId } from './lib/views';

// The themes the app has. A theme is a whole layout, not a set of colours: it decides how the app is navigated and how
// the screens are arranged. What the screens load and what their forms do is the same in every theme (lib/screen-data.ts,
// lib/task-screen.ts, lib/log-entry-screen.ts). See docs/themes.md before adding or removing one.

export interface Theme {
  /** Kept on the user's computer, so it never changes and is never used again for another theme. */
  id: string;
  name: string;
  /** Everything between the window's edges once there is a server. `windowView` is the one view a view window shows. */
  layout: Component<{ windowView: ViewId | null }>;
}

const PLAIN: Theme = { id: 'plain', name: 'Plain', layout: PlainLayout };

export const THEMES: readonly Theme[] = [PLAIN];

/** The theme with this id. Plain when the user has not chosen one, or chose one that the app no longer has. */
export const themeById = (id: string | null): Theme => THEMES.find((theme) => theme.id === id) ?? PLAIN;
