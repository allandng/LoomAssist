/** Where the calendar's event fetch stands. */
export type LoadState = 'loading' | 'ready' | 'error';

/**
 * What covers the grid. 'error' when nothing has ever loaded and the last try
 * failed (the grid would be blank), 'empty' when a loaded range has no events
 * and the user hasn't dismissed the hint, otherwise nothing. A failed reload
 * after a good one keeps the events on screen; the sync pill reports it.
 */
export function gridOverlay(o: { loaded: boolean; load: LoadState; emptyDismissed: boolean; rangeHasEvents: boolean }): 'error' | 'empty' | null {
  if (!o.loaded) return o.load === 'error' ? 'error' : null;
  if (o.load === 'error' || o.emptyDismissed || o.rangeHasEvents) return null;
  return 'empty';
}
