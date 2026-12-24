import type { StaticViewId } from '../lib/views';

export interface Place {
  view: StaticViewId;
  title: string;
  /** The outline of its icon, on a 24 by 24 grid */
  icon: string;
}

/** Where a user can go in this theme. "Day" is the dashboard's place and "My work" the to-do list's, so that both themes open the same views. */
export const PLACES: readonly Place[] = [
  { view: 'dashboard', title: 'Day', icon: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z' },
  { view: 'todo', title: 'My work', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  { view: 'calendar', title: 'Calendar', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { view: 'assistant', title: 'Assistant', icon: 'M12 4c-4.6 0-8 2.6-8 6 0 2 1.200 3.700 3 4.800L6 19l4.500-3.100c.5.1 1 .1 1.500.1 4.600 0 8-2.600 8-6s-3.400-6-8-6z' },
  { view: 'settings', title: 'Settings', icon: 'M5 7h8M17 7h2M5 17h2M11 17h8M15 5v4M9 15v4' },
];

/** What the theme calls a view, for a way back to it. */
export const placeTitle = (view: string): string => PLACES.find((place) => place.view === view)?.title ?? 'My work';
