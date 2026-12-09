import { describe, expect, it } from 'vitest';
import type { EventInput } from '@fullcalendar/core';
import { filterCounts, keepThisWeek, occurrencesOf, occurrenceWithRow, parseFCDate, type Occurrence } from '../occurrences';
import type { Event } from '../../../types';
import { at, baseEvent, dentist, standup } from './fixtures';

/** Wednesday 9 December 2026; its week runs from Sunday 6 Dec 00:00 to Sunday 13 Dec 00:00. */
const NOW = at(2026, 12, 9, 12, 0);

describe('parseFCDate', () => {
  it('has no date for a missing value, including a null from untyped data', () => {
    expect(parseFCDate(null as unknown as EventInput['start'])).toBeNull();
    expect(parseFCDate(undefined)).toBeNull();
  });

  it('has no date for text that only ends in a date', () => {
    expect(parseFCDate('x2026-12-09')).toBeNull();
  });
});

describe('occurrencesOf', () => {
  it('skips an input without a start, even when it has an end', () => {
    expect(occurrencesOf([{ id: '2', end: '2026-12-10T16:00:00', extendedProps: { event: dentist } }])).toEqual([]);
  });

  it('gives a timed input without an end thirty minutes', () => {
    const [o] = occurrencesOf([{ id: '2', start: '2026-12-10T15:00:00', extendedProps: { event: dentist } }]);
    expect(o.end).toEqual(at(2026, 12, 10, 15, 30));
  });

  it('gives an all-day input without an end the whole day', () => {
    const [o] = occurrencesOf([{ id: '2', start: '2026-12-10', allDay: true, extendedProps: { event: dentist } }]);
    expect(o.end).toEqual(at(2026, 12, 11));
  });
});

describe('occurrenceWithRow', () => {
  const renamed: Event = { ...dentist, title: 'Dentist (moved)' };

  it('keeps a series date and swaps in the fresher row', () => {
    const wed: Occurrence = {
      id: '1_2026-12-09', event: standup, instanceDate: '2026-12-09',
      start: at(2026, 12, 9, 9, 0), end: at(2026, 12, 9, 9, 30), allDay: false,
    };
    const fresher: Event = { ...standup, title: 'Standup (team)' };
    expect(occurrenceWithRow(fresher, wed)).toEqual({ ...wed, event: fresher });
  });

  it('uses the row\'s own times without a date', () => {
    expect(occurrenceWithRow(renamed, null)).toEqual({
      id: '2', event: renamed, start: at(2026, 12, 10, 15, 0), end: at(2026, 12, 10, 16, 0), allDay: false,
    });
  });

  it('marks an all-day row all-day without a date', () => {
    const allDay: Event = { ...baseEvent, id: 4, start_time: '2026-12-10T00:00:00', end_time: '2026-12-10T23:59:00', is_all_day: true };
    expect(occurrenceWithRow(allDay, null).allDay).toBe(true);
  });
});

describe('the week of now', () => {
  const input = (start: string): EventInput => ({ id: start, start, extendedProps: { event: dentist } });

  it('keeps what starts from Sunday 00:00 up to, not including, the next Sunday 00:00', () => {
    const inputs = [
      input('2026-12-05T23:59:00'),
      input('2026-12-06T00:00:00'),
      input('2026-12-12T23:59:00'),
      input('2026-12-13T00:00:00'),
    ];
    expect(keepThisWeek(inputs, NOW).map(i => i.id)).toEqual(['2026-12-06T00:00:00', '2026-12-12T23:59:00']);
  });

  it('counts this week\'s dates with the same bounds', () => {
    const occ = (start: Date): Occurrence => ({ id: String(start.getTime()), event: dentist, start, end: start, allDay: false });
    const counts = filterCounts([], [
      occ(at(2026, 12, 5, 23, 59)), occ(at(2026, 12, 6)), occ(at(2026, 12, 12, 23, 59)), occ(at(2026, 12, 13)),
    ], NOW);
    expect(counts.thisweek).toBe(2);
  });
});

describe('filterCounts', () => {
  it('counts only events whose checklist has items', () => {
    const events: Event[] = [
      { ...baseEvent, id: 1, checklist: '[{"text":"Bring notes","done":false}]' },
      { ...baseEvent, id: 2, checklist: '[]' },
      { ...baseEvent, id: 3, checklist: '' },
    ];
    expect(filterCounts(events, [], NOW).checklist).toBe(1);
  });
});
