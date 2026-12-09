export const PANEL_MIN_WIDTH = 1200;

export function initialPanelOpen(stored: string | null, width: number): boolean {
  if (stored === 'open') return true;
  if (stored === 'closed') return false;
  return width >= PANEL_MIN_WIDTH;
}
