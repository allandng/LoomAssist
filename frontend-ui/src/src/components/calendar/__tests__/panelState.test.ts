import { describe, expect, it } from 'vitest';
import { initialPanelOpen, PANEL_MIN_WIDTH } from '../panelState';

describe('calendar panel starts collapsed on narrow windows (CA6)', () => {
  it('with no stored choice, opens only at 1200px and wider', () => {
    expect(PANEL_MIN_WIDTH).toBe(1200);
    expect(initialPanelOpen(null, 960)).toBe(false);
    expect(initialPanelOpen(null, 1199)).toBe(false);
    expect(initialPanelOpen(null, 1200)).toBe(true);
  });

  it('a choice the user made wins at any width', () => {
    expect(initialPanelOpen('open', 960)).toBe(true);
    expect(initialPanelOpen('closed', 1600)).toBe(false);
  });
});
