import { SHARED_PLACES, type Place } from '../lib/places';

/** Where a user can go in this theme. The board takes the place of the dashboard and of the to-do list. */
export const PLACES: readonly Place[] = [
  { view: 'dashboard', title: 'Board', icon: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v12h-4z' },
  ...SHARED_PLACES,
];

/** What the theme calls a view, for a way back to it. */
export const placeTitle = (view: string): string => PLACES.find((place) => place.view === view)?.title ?? (view === 'about' ? 'About' : 'Board');
