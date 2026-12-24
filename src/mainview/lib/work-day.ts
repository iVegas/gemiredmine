import { writable } from 'svelte/store';

const SAVED_HOURS = 'gemiredmine.hoursPerDay';
const DEFAULT_HOURS = 8;

export const isWorkDay = (hours: number): boolean => hours > 0 && hours <= 24;

/** The choice the last run left on this computer, or 8 when there is none or it cannot be read. */
function savedHours(): number {
  try {
    const hours = Number(localStorage.getItem(SAVED_HOURS));
    return isWorkDay(hours) ? hours : DEFAULT_HOURS;
  } catch {
    return DEFAULT_HOURS;
  }
}

/** How many hours the user means to log on a working day. Redmine has no such setting. */
export const hoursPerDay = writable(savedHours());

/** Sets the hours of a working day, and keeps them on this computer. */
export function setHoursPerDay(hours: number) {
  if (!isWorkDay(hours)) return;
  hoursPerDay.set(hours);
  try {
    localStorage.setItem(SAVED_HOURS, String(hours));
  } catch {
    // Remembering the hours is a convenience. The app works without it.
  }
}
