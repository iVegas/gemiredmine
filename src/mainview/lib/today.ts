import { readable } from 'svelte/store';
import { toDateKey } from './calendar';

/** Today as YYYY-MM-DD. It moves on at midnight, also in an app that is left open overnight. */
export const today = readable(toDateKey(new Date()), (set) => {
  const update = () => set(toDateKey(new Date()));
  update();
  const timer = setInterval(update, 30_000);
  return () => clearInterval(timer);
});
