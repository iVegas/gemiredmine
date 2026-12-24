import { readable } from 'svelte/store';

/** Whether the window matches a media query. True where that cannot be told, so tests see the widest layout. */
export function media(query: string) {
  if (typeof matchMedia === 'undefined') return readable(true);
  const list = matchMedia(query);
  return readable(list.matches, (set) => {
    const update = () => set(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  });
}
