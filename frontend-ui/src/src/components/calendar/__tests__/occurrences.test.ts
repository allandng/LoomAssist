import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFCEvents, toFCEvents } from '../../../lib/eventUtils';
import { densityByDay, filterCounts, keepThisWeek, localDay, occurrencesOf, parseFCDate } from '../occurrences';
import type { Event } from '../../../types';
import { dentist, standup } from './fixtures';

const oneOff = dentist;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 9, 12)); // Wednesday 9 Dec 2026
});
afterEach(() => vi.useRealTimers());

const all = (events: Event[]) => occurrencesOf(events.flatMap(e => toFCEvents(e, [])));

describe('occurrences', () => {
  it('a series gives one occurrence per date, each tied to the master row and its instance date', () => {
    const occ = all([standup]).filter(o => localDay(o.start) === '2026-12-07');
    expect(occ).toHaveLength(1);
    expect(occ[0].event).toBe(standup);
    expect(occ[0].instanceDate).toBeTruthy();
    expect(occ[0].start.getHours()).toBe(9);
    expect(occ[0].end.getMinutes()).toBe(30);
  });

  it('prep blocks are not occurrences', () => {
    const lecture: Event = { ...oneOff, event_type: 'lecture', prep_minutes: 15 };
    expect(toFCEvents(lecture, [])).toHaveLength(2);
    expect(all([lecture])).toHaveLength(1);
  });

  it('a date-only start is local midnight', () => {
    const d = parseFCDate('2026-12-09')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 9, 0]);
  });
});

describe('"This week" counts and filters each occurrence (CA4)', () => {
  it('counts the five standups of this week, plus the one-off', () => {
    const events = [standup, oneOff];
    expect(filterCounts(events, all(events), new Date()).thisweek).toBe(6);
  });

  it('the filter keeps this week\'s standups and drops other weeks', () => {
    const inputs = buildFCEvents([standup, oneOff], [], new Set(), new Set());
    const kept = occurrencesOf(keepThisWeek(inputs, new Date()));
    expect(kept.map(o => localDay(o.start)).sort()).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-10', '2026-12-11',
    ]);
  });

  it('recurring and checklist counts stay per series', () => {
    const withList: Event = { ...oneOff, id: 3, checklist: '[{"text":"a","done":false}]' };
    const events = [standup, oneOff, withList];
    const counts = filterCounts(events, all(events), new Date());
    expect(counts.recurring).toBe(1);
    expect(counts.checklist).toBe(1);
  });
});

describe('density dots follow occurrences (CA4)', () => {
  it('a December weekday has a standup dot even though the series started in April', () => {
    const map = densityByDay(all([standup]));
    expect(map.get('2026-12-09')).toEqual({ 1: 1 });
    expect(map.get('2026-12-12')).toBeUndefined(); // Saturday
  });
});
