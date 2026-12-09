export type LoadState = 'loading' | 'ready' | 'error';

export function gridOverlay(o: { loaded: boolean; load: LoadState; emptyDismissed: boolean; rangeHasEvents: boolean }): 'error' | 'empty' | null {
  if (!o.loaded) return o.load === 'error' ? 'error' : null;
  if (o.load === 'error' || o.emptyDismissed || o.rangeHasEvents) return null;
  return 'empty';
}
