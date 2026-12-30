/**
 * Scrolls the part of the page an element is in so that the element is in the middle of it, or starts at its top when it is
 * taller. `scrollIntoView` would also scroll the frame of a layout, which the user could not scroll back.
 */
export function reveal(element: Element) {
  let pane = element.parentElement;
  while (pane && !['auto', 'scroll'].includes(getComputedStyle(pane).overflowY)) pane = pane.parentElement;
  if (!pane) return;
  const shown = pane.getBoundingClientRect();
  const { top, height } = element.getBoundingClientRect();
  pane.scrollTop += top - shown.top - Math.max(0, (shown.height - height) / 2);
}
