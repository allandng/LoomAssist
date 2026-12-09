import { describe, expect, it, vi } from 'vitest';
import type { Occurrence } from '../occurrences';
import { deletePrompt, nextSelection } from '../selection';
import { at, dentist, standup } from './fixtures';

const UNDO = 'You can undo from the toast.';

const seriesDate = (day: number): Occurrence => ({
  id: `1_2026-12-${String(day).padStart(2, '0')}`, event: standup, instanceDate: `2026-12-${String(day).padStart(2, '0')}`,
  start: at(2026, 12, day, 9, 0), end: at(2026, 12, day, 9, 30), allDay: false,
});
const dentistOcc: Occurrence = {
  id: '2', event: dentist, start: at(2026, 12, 10, 15, 0), end: at(2026, 12, 10, 16, 0), allDay: false,
};
/** A series row without a date, as a caller holding only the row passes it. */
const standupRow: Occurrence = {
  id: '1', event: standup, start: at(2026, 4, 20, 9, 0), end: at(2026, 4, 20, 9, 30), allDay: false,
};

describe('nextSelection', () => {
  it('a plain click replaces a selection of several with the clicked date', () => {
    expect(nextSelection(new Set(['a', 'b']), 'c', false)).toEqual(new Set(['c']));
  });

  it('a plain click on one of several selected dates keeps only that date', () => {
    expect(nextSelection(new Set(['a', 'b']), 'a', false)).toEqual(new Set(['a']));
  });

  it('a plain click on another date moves a single selection to it', () => {
    expect(nextSelection(new Set(['a']), 'b', false)).toEqual(new Set(['b']));
  });
});

describe('deletePrompt', () => {
  it('names the date of a series in the scope question', async () => {
    // A fresh load, so the date formatter is built in this test rather than once per file.
    vi.resetModules();
    const { deletePrompt: freshPrompt } = await import('../selection');
    const wed = seriesDate(9);
    const day = wed.start.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const p = freshPrompt([wed]);
    expect(p).toEqual({
      kind: 'scope',
      ask: {
        title: 'Delete "Standup"?',
        description: `"Standup" repeats. Delete only ${day}, or every date? ${UNDO}`,
        destructive: true,
      },
    });
    expect(day).toMatch(/9/);
  });

  it('asks a plain confirm for a series row without a date', () => {
    expect(deletePrompt([standupRow])).toEqual({ kind: 'confirm', title: 'Delete "Standup"?', description: UNDO });
  });

  it('says "All" when every selected date belongs to a series', () => {
    expect(deletePrompt([seriesDate(9), seriesDate(10)])).toEqual({
      kind: 'confirm', title: 'Delete 2 events?',
      description: `All are dates of a repeating event. Only those dates go; the rest of each series stays. ${UNDO}`,
    });
  });

  it('says "1 is a date" when one of several selected dates belongs to a series', () => {
    expect(deletePrompt([seriesDate(9), dentistOcc])).toEqual({
      kind: 'confirm', title: 'Delete 2 events?',
      description: `1 is a date of a repeating event. Only those dates go; the rest of each series stays. ${UNDO}`,
    });
  });

  it('only offers undo when none of several selected events repeats', () => {
    const lunch: Occurrence = { ...dentistOcc, id: '5', event: { ...dentist, id: 5, title: 'Lunch' } };
    expect(deletePrompt([dentistOcc, lunch])).toEqual({ kind: 'confirm', title: 'Delete 2 events?', description: UNDO });
  });

  it('does not count a series row without a date as a date of a series', () => {
    expect(deletePrompt([standupRow, dentistOcc])).toEqual({ kind: 'confirm', title: 'Delete 2 events?', description: UNDO });
  });
});
