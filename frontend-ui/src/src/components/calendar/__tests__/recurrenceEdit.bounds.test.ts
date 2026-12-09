import { describe, expect, it } from 'vitest';
import { toFCEvents } from '../../../lib/eventUtils';
import { occurrencesOf, type Occurrence } from '../occurrences';
import {
  changeFromFC, planDelete, planDuplicate, planOccurrenceChange, planSnooze, shiftSeries, type EventOp,
} from '../recurrenceEdit';
import type { Event } from '../../../types';
import { at, baseEvent, dentist, standup } from './fixtures';

const same = (minutes: number) => ({ days: 0, minutes });

/** The one date of a one-off row, as the grid hands it over. */
const only = (ev: Event): Occurrence => occurrencesOf(toFCEvents(ev, []))[0]!;

describe('shiftSeries keeps a series start inside its day', () => {
  it('moves the start to midnight, the first minute of the day', () => {
    expect(shiftSeries(standup, same(-540), same(-540))).toMatchObject({
      start_time: '2026-04-20T00:00:00', end_time: '2026-04-20T00:30:00',
    });
  });

  it('refuses a start one minute before midnight', () => {
    expect(shiftSeries(standup, same(-541), same(-541))).toBeNull();
  });

  it('moves the start to 23:59, the last minute of the day', () => {
    expect(shiftSeries(standup, same(899), same(899))).toMatchObject({
      start_time: '2026-04-20T23:59:00', end_time: '2026-04-21T00:29:00',
    });
  });

  it('refuses a start that reaches the next day', () => {
    expect(shiftSeries(standup, same(900), same(900))).toBeNull();
  });
});

describe('shiftSeries keeps the end after the start', () => {
  it('refuses an end resized onto the start', () => {
    expect(shiftSeries(standup, same(0), same(-30))).toBeNull();
  });

  it('keeps an end one minute after the start', () => {
    expect(shiftSeries(standup, same(0), same(-29))).toMatchObject({
      start_time: '2026-04-20T09:00:00', end_time: '2026-04-20T09:01:00',
    });
  });

  it('stretches a series without per-day times past midnight, and leaves it without them', () => {
    const after = shiftSeries(standup, same(0), { days: 1, minutes: 0 });
    expect(after).toMatchObject({
      start_time: '2026-04-20T09:00:00', end_time: '2026-04-21T09:30:00', per_day_times: '',
    });
  });
});

describe('shiftSeries moves the date lists', () => {
  it('moves each skipped date by the day shift', () => {
    const ev = { ...standup, skipped_dates: '2026-12-09,2026-12-16' };
    expect(shiftSeries(ev, { days: 1, minutes: 0 }, { days: 1, minutes: 0 })?.skipped_dates).toBe('2026-12-10,2026-12-17');
  });

  it('keeps an empty skip list and an empty weekday list empty', () => {
    const ev = { ...standup, skipped_dates: '', recurrence_days: '' };
    expect(shiftSeries(ev, { days: 1, minutes: 0 }, { days: 1, minutes: 0 })).toMatchObject({
      skipped_dates: '', recurrence_days: '',
    });
  });

  it('wraps the weekdays past Saturday and lists them in order', () => {
    const ev = { ...standup, recurrence_days: '1,6' };
    expect(shiftSeries(ev, { days: 2, minutes: 0 }, { days: 2, minutes: 0 })?.recurrence_days).toBe('1,3');
  });
});

describe('shiftSeries and per-day times', () => {
  const perDay = (ev: Event) => JSON.parse(ev.per_day_times!) as Record<string, { start: string; end: string }>;

  it('writes shifted per-day times as zero-padded HH:MM', () => {
    const ev = { ...standup, per_day_times: JSON.stringify({ 1: { start: '09:05', end: '10:00' } }) };
    const after = shiftSeries(ev, same(-60), same(-60));
    expect(after && perDay(after)).toEqual({ 1: { start: '08:05', end: '09:00' } });
  });

  describe('a per-day time earlier than the row start', () => {
    const ev: Event = {
      ...standup, start_time: '2026-04-20T10:00:00', end_time: '2026-04-20T10:30:00',
      per_day_times: JSON.stringify({ 1: { start: '08:00', end: '09:00' } }),
    };

    it('may move to start at midnight', () => {
      const after = shiftSeries(ev, same(-480), same(-480));
      expect(after && perDay(after)).toEqual({ 1: { start: '00:00', end: '01:00' } });
    });

    it('may not move to before midnight', () => {
      expect(shiftSeries(ev, same(-481), same(-481))).toBeNull();
    });
  });

  describe('a per-day time later than the row end', () => {
    const ev: Event = {
      ...standup, start_time: '2026-04-20T09:00:00', end_time: '2026-04-20T11:00:00',
      per_day_times: JSON.stringify({ 1: { start: '13:00', end: '14:00' } }),
    };

    it('may not be resized to end at its start', () => {
      expect(shiftSeries(ev, same(0), same(-60))).toBeNull();
    });

    it('may be resized to last one minute', () => {
      const after = shiftSeries(ev, same(0), same(-59));
      expect(after && perDay(after)).toEqual({ 1: { start: '13:00', end: '13:01' } });
    });
  });

  it('refuses an end moved to another day than the start', () => {
    const ev = { ...standup, per_day_times: JSON.stringify({ 1: { start: '09:00', end: '09:30' } }) };
    expect(shiftSeries(ev, same(0), { days: 1, minutes: 0 })).toBeNull();
  });
});

describe('changeFromFC', () => {
  it('keeps a timed event\'s length when FullCalendar reports no end after a move', () => {
    const c = changeFromFC(
      { start: at(2026, 12, 10, 9, 0), end: at(2026, 12, 10, 9, 30), allDay: false },
      { start: at(2026, 12, 10, 11, 0), end: null, allDay: false },
    );
    expect(c.newEnd).toEqual(at(2026, 12, 10, 11, 30));
  });
});

const conference: Event = {
  ...baseEvent, id: 3, title: 'Conference',
  start_time: '2026-12-10T00:00:00', end_time: '2026-12-12T23:59:00', is_all_day: true,
};

describe('moving a one-off', () => {
  it('turns a timed event dropped on the all-day row into an all-day event', () => {
    const ops = planOccurrenceChange(dentist, undefined, {
      oldStart: at(2026, 12, 10, 15, 0), oldEnd: at(2026, 12, 10, 16, 0),
      newStart: at(2026, 12, 12), newEnd: at(2026, 12, 13), wasAllDay: false, allDay: true,
    }, 'one');
    expect(ops).toEqual([{
      kind: 'update', id: 2, before: dentist,
      after: { ...dentist, start_time: '2026-12-12T00:00:00', end_time: '2026-12-12T23:59:00', is_all_day: true },
    }]);
  });

  it('snoozes a multi-day all-day event without shortening it', () => {
    expect(planSnooze([only(conference)], 2)).toEqual([{
      kind: 'update', id: 3, before: conference,
      after: { ...conference, start_time: '2026-12-12T00:00:00', end_time: '2026-12-14T23:59:00' },
    }]);
  });

  it('snoozes a timed event by whole days', () => {
    expect(planSnooze([only(dentist)], 1)).toEqual([{
      kind: 'update', id: 2, before: dentist,
      after: { ...dentist, start_time: '2026-12-11T15:00:00', end_time: '2026-12-11T16:00:00' },
    }]);
  });
});

/** A series row handed over without a date, the way a caller with only the row would. */
const standupRow: Occurrence = {
  id: '1', event: standup, start: at(2026, 4, 20, 9, 0), end: at(2026, 4, 20, 9, 30), allDay: false,
};

describe('a series row without a date acts on the whole row', () => {
  it('moves the row', () => {
    const ops = planOccurrenceChange(standup, undefined, {
      oldStart: at(2026, 4, 20, 9, 0), oldEnd: at(2026, 4, 20, 9, 30),
      newStart: at(2026, 4, 21, 9, 0), newEnd: at(2026, 4, 21, 9, 30),
    }, 'one');
    expect(ops).toEqual([{
      kind: 'update', id: 1, before: standup,
      after: { ...standup, start_time: '2026-04-21T09:00:00', end_time: '2026-04-21T09:30:00' },
    }]);
  });

  it('snoozes the row', () => {
    expect(planSnooze([standupRow], 2)).toEqual([{
      kind: 'update', id: 1, before: standup,
      after: { ...standup, start_time: '2026-04-22T09:00:00', end_time: '2026-04-22T09:30:00' },
    }]);
  });

  it('deletes the row even for "this event"', () => {
    expect(planDelete([standupRow], 'one')).toEqual([{ kind: 'delete', event: standup }]);
  });
});

describe('planDelete', () => {
  it('deletes a one-off for "this event"', () => {
    expect(planDelete([only(dentist)], 'one')).toEqual([{ kind: 'delete', event: dentist }]);
  });
});

describe('planSnooze on a date of a series', () => {
  /** A series date as the grid hands it over. */
  const dateOf = (ev: Event, day: string) =>
    occurrencesOf(toFCEvents(ev, [])).find(o => o.instanceDate === day)!;

  it('moves a date of an all-day series as an all-day one-off', () => {
    const allDaySeries: Event = { ...standup, start_time: '2026-04-20T00:00:00', end_time: '2026-04-20T23:59:00', is_all_day: true };
    const wed = dateOf(allDaySeries, '2026-12-09');
    expect(wed.allDay).toBe(true);
    const ops = planSnooze([wed], 1);
    expect(ops).toHaveLength(2);
    expect(ops[0]).toMatchObject({
      kind: 'create',
      payload: { start_time: '2026-12-10T00:00:00', end_time: '2026-12-10T23:59:00', is_all_day: true, is_recurring: false },
    });
    expect(ops[1]).toEqual({ kind: 'skip', id: 1, date: '2026-12-09' });
  });

  it('moves a date of a timed series as a timed one-off', () => {
    const ops = planSnooze([dateOf(standup, '2026-12-09')], 1);
    expect(ops).toHaveLength(2);
    expect(ops[0]).toMatchObject({
      kind: 'create',
      payload: { start_time: '2026-12-10T09:00:00', end_time: '2026-12-10T09:30:00', is_all_day: false, is_recurring: false },
    });
    expect(ops[1]).toEqual({ kind: 'skip', id: 1, date: '2026-12-09' });
  });
});

describe('planDuplicate', () => {
  const create = (ops: EventOp[]) => {
    expect(ops).toHaveLength(1);
    expect(ops[0].kind).toBe('create');
    return (ops[0] as Extract<EventOp, { kind: 'create' }>).payload;
  };

  it('copies one date of a series as a one-off at the new time', () => {
    const wed: Occurrence = {
      id: '1_2026-12-09', event: standup, instanceDate: '2026-12-09',
      start: at(2026, 12, 9, 9, 0), end: at(2026, 12, 9, 9, 30), allDay: false,
    };
    expect(create(planDuplicate(wed, at(2026, 12, 11, 13, 0), at(2026, 12, 11, 13, 30)))).toMatchObject({
      title: 'Standup', start_time: '2026-12-11T13:00:00', end_time: '2026-12-11T13:30:00',
      is_all_day: false, is_recurring: false, recurrence_days: '', recurrence_end: '',
    });
  });

  it('copies an all-day date as an all-day one-off', () => {
    expect(create(planDuplicate(only(conference), at(2026, 12, 20), at(2026, 12, 21)))).toMatchObject({
      title: 'Conference', start_time: '2026-12-20T00:00:00', end_time: '2026-12-20T23:59:00', is_all_day: true,
    });
  });
});
