/**
 * Whether the calendar's left panel starts open. Below 1200px the panel would
 * squeeze the grid (460px at 960), so it starts collapsed there. A choice the
 * user made with the toggle is stored and wins at any width.
 */
export const PANEL_MIN_WIDTH = 1200;

/** `stored` is the saved toggle value: 'open', 'closed' or null for no choice yet. */
export function initialPanelOpen(stored: string | null, width: number): boolean {
  if (stored === 'open') return true;
  if (stored === 'closed') return false;
  return width >= PANEL_MIN_WIDTH;
}
