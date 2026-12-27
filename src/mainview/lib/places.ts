import type { StaticViewId } from './views';

/** One of the places in a theme's navigation */
export interface Place {
  view: StaticViewId;
  title: string;
  /** The outline of its icon, on a 24 by 24 grid */
  icon: string;
}

/** The places that are the same in every theme with a navigation of its own. */
export const SHARED_PLACES: readonly Place[] = [
  { view: 'calendar', title: 'Calendar', icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { view: 'assistant', title: 'Assistant', icon: 'M12 4c-4.6 0-8 2.6-8 6 0 2 1.200 3.700 3 4.800L6 19l4.500-3.100c.5.1 1 .1 1.500.1 4.600 0 8-2.600 8-6s-3.400-6-8-6z' },
  { view: 'settings', title: 'Settings', icon: 'M5 7h8M17 7h2M5 17h2M11 17h8M15 5v4M9 15v4' },
];
