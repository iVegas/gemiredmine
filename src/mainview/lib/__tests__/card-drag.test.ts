import { fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCardDrag } from '../card-drag';

describe('dragging a card', () => {
  const drop = vi.fn();
  const opened = vi.fn();
  let card: HTMLElement;
  let cards: ReturnType<typeof createCardDrag<string>>;

  const pointer = (type: string, x: number, y = 0) => new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, pointerType: 'mouse', clientX: x, clientY: y });

  beforeEach(() => {
    vi.resetAllMocks();
    document.body.innerHTML = '<div id="card"><span data-no-drag>Move</span></div><div data-drop="2" id="column"></div>';
    card = document.getElementById('card')!;
    document.elementFromPoint = (x: number) => (x > 100 ? document.getElementById('column') : null);
    cards = createCardDrag<string>({ scroller: () => null, drop });
    card.addEventListener('pointerdown', (event) => cards.press(event, 'a task'));
    card.addEventListener('click', opened);
  });

  afterEach(() => cards.stop());

  it('leaves a click a click, even when the hand is not quite still', async () => {
    await fireEvent(card, pointer('pointerdown', 10));
    await fireEvent(window, pointer('pointermove', 13));
    expect(get(cards.drag)).toBeNull();
    await fireEvent(window, pointer('pointerup', 13));
    await fireEvent.click(card);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(drop).not.toHaveBeenCalled();
  });

  it('drops the card on what is under the pointer, and the click that follows does not open it', async () => {
    await fireEvent(card, pointer('pointerdown', 10));
    await fireEvent(window, pointer('pointermove', 150));
    expect(get(cards.drag)).toMatchObject({ item: 'a task', x: 150, over: '2' });
    await fireEvent(window, pointer('pointerup', 150));
    await fireEvent.click(card);
    expect(drop).toHaveBeenCalledExactlyOnceWith('a task', '2');
    expect(opened).not.toHaveBeenCalled();
    expect(get(cards.drag)).toBeNull();
  });

  it('lets go of the card on Escape, and when it is dropped on nothing', async () => {
    await fireEvent(card, pointer('pointerdown', 10));
    await fireEvent(window, pointer('pointermove', 150));
    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(get(cards.drag)).toBeNull();
    await fireEvent(window, pointer('pointerup', 150));

    await fireEvent(card, pointer('pointerdown', 10));
    await fireEvent(window, pointer('pointermove', 50));
    await fireEvent(window, pointer('pointerup', 50));
    expect(drop).not.toHaveBeenCalled();
  });

  it('does not start on the buttons of a card', async () => {
    await fireEvent(card.querySelector('span')!, pointer('pointerdown', 10));
    await fireEvent(window, pointer('pointermove', 150));
    expect(get(cards.drag)).toBeNull();
  });
});
