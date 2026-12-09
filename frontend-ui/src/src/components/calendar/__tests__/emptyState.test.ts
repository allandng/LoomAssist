import { describe, expect, it } from 'vitest';
import { emptyStateCopy } from '../emptyState';

describe('empty-state copy (CA13)', () => {
  it('says how to add an event without a key hint', () => {
    expect(emptyStateCopy('Week', false)).toEqual({ title: 'No events this week', description: 'Drag across the grid to add one.' });
  });

  it('names the period of the view', () => {
    expect(emptyStateCopy('Month', false).title).toBe('No events this month');
    expect(emptyStateCopy('Day', false).title).toBe('No events this day');
  });

  it('points at hidden timelines or filters when they hide events', () => {
    expect(emptyStateCopy('Week', true).description).toBe('Timelines or filters are hiding events. Clear them in the panel, or create a new one.');
  });
});
