import type { Component } from 'svelte';
import PlainLayout from './PlainLayout.svelte';
import PlainPicture from './PlainPicture.svelte';
import BoardLayout from './board/BoardLayout.svelte';
import BoardPicture from './board/BoardPicture.svelte';
import WorkbenchLayout from './workbench/WorkbenchLayout.svelte';
import WorkbenchPicture from './workbench/WorkbenchPicture.svelte';
import type { ViewId } from './lib/views';
import type { BuildInfo } from '../shared/build-info';
import { buildInfo } from '../shared/build-info.generated';

// The themes the app has. A theme is a whole layout, not a set of colours: it decides how the app is navigated and how
// the screens are arranged. What the screens load and what their forms do is the same in every theme (lib/screen-data.ts,
// lib/task-screen.ts, lib/log-entry-screen.ts). See docs/themes.md before adding or removing one.

export interface Theme {
  /** Kept on the user's computer, so it never changes and is never used again for another theme. */
  id: string;
  name: string;
  /** What it is like, for the user who chooses */
  description: string;
  /** A small picture of it, for the same user */
  picture: Component;
  /** Whether it is still being tried. Such a theme is marked, and is not in the stable version. */
  preview?: boolean;
  /** Whether it shows a day against the hours the user means to log, so that Settings asks for them */
  usesWorkDay?: boolean;
  /** Everything between the window's edges once there is a server. `windowView` is the one view a view window shows. */
  layout: Component<{ windowView: ViewId | null }>;
}

const PLAIN: Theme = {
  id: 'plain',
  name: 'Plain',
  description: 'Views in tabs, with a dashboard, a calendar and a to-do list.',
  picture: PlainPicture,
  layout: PlainLayout,
};

const WORKBENCH: Theme = {
  id: 'workbench',
  name: 'Workbench',
  description: 'Your tasks beside the one you work on, and a day to fill with time.',
  preview: true,
  usesWorkDay: true,
  picture: WorkbenchPicture,
  layout: WorkbenchLayout,
};

const BOARD: Theme = {
  id: 'board',
  name: 'Board',
  description: 'Your tasks as cards that you move from one status to the next.',
  preview: true,
  usesWorkDay: true,
  picture: BoardPicture,
  layout: BoardLayout,
};

/** The themes a version of the app offers: the stable one leaves out those that are still being tried. */
export const themesFor = (channel: BuildInfo['channel']): readonly Theme[] =>
  [PLAIN, WORKBENCH, BOARD].filter((theme) => channel !== 'stable' || !theme.preview);

export const THEMES = themesFor(buildInfo.channel);

/** The theme with this id. Plain when the user has not chosen one, or chose one that the app no longer has. */
export const themeById = (id: string | null): Theme => THEMES.find((theme) => theme.id === id) ?? PLAIN;
