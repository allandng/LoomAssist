// The card opens beside the slot that was clicked. A slot can be cut off by
// the window edge (the last row of the grid), and the card must still sit
// wholly inside the window, 8px from every edge.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QuickCreatePopover, type QuickCreateAnchor } from '../QuickCreatePopover';
import { at } from './fixtures';

const W = 1280, H = 820, CARD_W = 320, CARD_H = 300, MARGIN = 8;
const work = { id: 1, name: 'Work', description: '', color: '#6366f1' };

beforeEach(() => {
  vi.stubGlobal('innerWidth', W);
  vi.stubGlobal('innerHeight', H);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const size = this.getAttribute('role') === 'dialog' ? { width: CARD_W, height: CARD_H } : { width: 0, height: 0 };
    return { x: 0, y: 0, top: 0, left: 0, right: size.width, bottom: size.height, ...size, toJSON: () => ({}) } as DOMRect;
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function placed(anchor: QuickCreateAnchor) {
  render(
    <QuickCreatePopover
      start={at(2026, 12, 9, 20)} end={at(2026, 12, 9, 21)} allDay={false} anchor={anchor}
      timelines={[work]} templates={[]} defaultTimelineId={1}
      onSubmit={vi.fn()} onMoreOptions={vi.fn()} onDiscard={vi.fn()} onNewTimeline={vi.fn()}
    />,
  );
  const card = screen.getByRole('dialog');
  return { top: parseFloat(card.style.top), left: parseFloat(card.style.left) };
}

describe('the quick-create card', () => {
  it.each([
    // The 20:00 row is the last, partly shown row: its bottom is past the window.
    ['a slot cut off by the bottom edge', { top: 800, bottom: 830, left: 400, right: 560 }],
    ['a slot cut off by the top edge', { top: -20, bottom: 10, left: 400, right: 560 }],
    ['a slot at the right edge', { top: 300, bottom: 330, left: 1100, right: 1270 }],
    ['a slot at the bottom right corner', { top: 790, bottom: 819, left: 1100, right: 1270 }],
  ])('stays inside the window for %s', (_name, anchor) => {
    const { top, left } = placed(anchor);
    expect(top).toBeGreaterThanOrEqual(MARGIN);
    expect(left).toBeGreaterThanOrEqual(MARGIN);
    expect(top + CARD_H).toBeLessThanOrEqual(H - MARGIN);
    expect(left + CARD_W).toBeLessThanOrEqual(W - MARGIN);
  });

  it('opens beside the slot, level with its top, when there is room', () => {
    expect(placed({ top: 300, bottom: 330, left: 400, right: 560 })).toEqual({ top: 300, left: 570 });
  });
});
