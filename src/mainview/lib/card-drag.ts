import { writable } from 'svelte/store';

// Dragging a card with a mouse or a pen. A finger scrolls the board instead, and every card also has a "Move" button.
// It follows pointer events and not the browser's own drag and drop, which looks and works differently in each webview.

export interface CardDrag<T> {
  item: T;
  /** Where the pointer is, in the window */
  x: number;
  y: number;
  /** Where it holds the card, from the card's top left corner */
  dx: number;
  dy: number;
  width: number;
  /** The `data-drop` of what the card would be dropped on */
  over: string | null;
}

/** How far the pointer moves, in pixels, before a press becomes a drag. */
const THRESHOLD = 6;
/** How close to the edge of the board the pointer makes it scroll, and by how much in each frame. */
const EDGE = 56;
const STEP = 14;

export function createCardDrag<T>({ scroller, drop }: { scroller: () => HTMLElement | null; drop: (item: T, target: string) => void }) {
  const drag = writable<CardDrag<T> | null>(null);
  let stop = () => {};

  function press(event: PointerEvent, item: T) {
    if (event.button !== 0 || event.pointerType === 'touch' || (event.target as Element).closest('[data-no-drag]')) return;
    stop();
    const { pointerId, clientX: startX, clientY: startY } = event;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    let current: CardDrag<T> | null = null;
    let frame = 0;

    const targetAt = (x: number, y: number) => document.elementFromPoint?.(x, y)?.closest<HTMLElement>('[data-drop]')?.dataset.drop ?? null;

    function follow(x: number, y: number) {
      current = { item, x, y, dx: startX - box.left, dy: startY - box.top, width: box.width, over: targetAt(x, y) };
      drag.set(current);
    }

    function scroll() {
      const element = scroller();
      if (current && element) {
        const { left, right } = element.getBoundingClientRect();
        const by = current.x < left + EDGE ? -STEP : current.x > right - EDGE ? STEP : 0;
        const before = element.scrollLeft;
        if (by !== 0) element.scrollLeft += by;
        // The columns moved under a pointer that is still, so what it is over may be another one.
        if (element.scrollLeft !== before) follow(current.x, current.y);
      }
      frame = requestAnimationFrame(scroll);
    }

    function onMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      const { clientX: x, clientY: y } = moveEvent;
      if (!current) {
        if (Math.hypot(x - startX, y - startY) < THRESHOLD) return;
        frame = requestAnimationFrame(scroll);
      }
      moveEvent.preventDefault();
      follow(x, y);
    }

    function onUp(upEvent: PointerEvent) {
      if (upEvent.pointerId !== pointerId) return;
      if (current) {
        follow(upEvent.clientX, upEvent.clientY);
        ignoreNextClick();
      }
      const { over } = current ?? { over: null };
      stop();
      if (over !== null) drop(item, over);
    }

    function onKey(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== 'Escape' || !current) return;
      keyEvent.preventDefault();
      stop();
      // The button is still down, and letting go of it is not a click on the card.
      window.addEventListener('pointerup', ignoreNextClick, { once: true });
    }

    const onCancel = () => stop();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('keydown', onKey);
    stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('keydown', onKey);
      cancelAnimationFrame(frame);
      current = null;
      drag.set(null);
      stop = () => {};
    };
  }

  /** The end of a drag is followed by a click on what is under the pointer, which the user did not mean. */
  function ignoreNextClick() {
    const ignore = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('click', ignore, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', ignore, { capture: true }), 50);
  }

  return { drag: { subscribe: drag.subscribe }, press, stop: () => stop() };
}
