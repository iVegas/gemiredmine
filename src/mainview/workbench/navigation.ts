import { SHARED_PLACES, type Place } from '../lib/places';

/** Where a user can go in this theme. "Day" is the dashboard's place and "My work" the to-do list's, so that every theme opens the same views. */
export const PLACES: readonly Place[] = [
  { view: 'dashboard', title: 'Day', icon: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z' },
  { view: 'todo', title: 'My work', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
  ...SHARED_PLACES,
];

/** What the theme calls a view, for a way back to it. */
export const placeTitle = (view: string): string => PLACES.find((place) => place.view === view)?.title ?? 'My work';
