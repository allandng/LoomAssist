import { describe, expect, it } from 'vitest';
import { gridOverlay } from '../loadState';

const base = { loaded: false, emptyDismissed: false, rangeHasEvents: false };

describe('what covers the grid while events load (CA10)', () => {
  it('a first load that fails shows the error with Retry, not a blank grid', () => {
    expect(gridOverlay({ ...base, load: 'error' })).toBe('error');
  });

  it('nothing covers the grid while the first load runs', () => {
    expect(gridOverlay({ ...base, load: 'loading' })).toBeNull();
  });

  it('an empty range after a load shows the empty state until dismissed', () => {
    expect(gridOverlay({ ...base, loaded: true, load: 'ready' })).toBe('empty');
    expect(gridOverlay({ ...base, loaded: true, load: 'ready', emptyDismissed: true })).toBeNull();
    expect(gridOverlay({ ...base, loaded: true, load: 'ready', rangeHasEvents: true })).toBeNull();
  });

  it('a later failed reload keeps the loaded events and does not claim the range is empty', () => {
    expect(gridOverlay({ ...base, loaded: true, load: 'error' })).toBeNull();
  });
});
