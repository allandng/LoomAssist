import { describe, expect, it } from 'vitest';
import { toFCEvents } from '../../../lib/eventUtils';
import { localDay, occurrencesOf } from '../occurrences';
import {
  applyShift, changeFromFC, detachOccurrence, planDelete, planOccurrenceChange, planSnooze, shiftBetween,
  type EventOp, type OccurrenceChange,
} from '../recurrenceEdit';
import type { Event } from '../../../types';
import { at, dentist, standup } from './fixtures';

const occurrencesOfRow = (ev: Event) => occurrencesOf(toFCEvents(ev, []));
const stamp = (d: Date) => `${localDay(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const spans = (ev: Event) => occurrencesOfRow(ev).map(o => `${stamp(o.start)}-${stamp(o.end)}`);

function updated(ops: EventOp[] | null): Event {
  expect(ops).not.toBeNull();
  const up = ops!.filter(o => o.kind === 'update');
  expect(up).toHaveLength(1);
  return (up[0] as Extract<EventOp, { kind: 'update' }>).after;
}

/** The standup's Wednesday 9 Dec date, as FullCalendar hands it to a drop. */
const wedDec9 = occurrencesOfRow(standup).find(o => localDay(o.start) === '2026-12-09')!;

describe('shifts are wall-clock days and minutes', () => {
  it('shiftBetween and applyShift round-trip', () => {
    const s = shiftBetween(at(2026, 12, 7, 23, 0), at(2026, 12, 8, 0, 30));
    expect(s).toEqual({ days: 1, minutes: -1350 });
    expect(stamp(applyShift(at(2026, 4, 20, 23, 0), s))).toBe('2026-04-21 00:30');
  });
});

describe('changeFromFC', () => {
  it('keeps the old length when FullCalendar reports no end', () => {
    const c = changeFromFC(
      { start: at(2026, 12, 10), end: null, allDay: true },
      { start: at(2026, 12, 12), end: null, allDay: true },
    );
    expect(c.newEnd).toEqual(at(2026, 12, 13));
  });

  it('a drop from the all-day row onto the grid lasts an hour', () => {
    const c = changeFromFC(
      { start: at(2026, 12, 10), end: null, allDay: true },
      { start: at(2026, 12, 10, 14), end: null, allDay: false },
    );
    expect([c.newEnd, c.wasAllDay, c.allDay]).toEqual([at(2026, 12, 10, 15), true, false]);
  });
});

describe('dragging one date of a series never rewrites the series start (CA1)', () => {
  const drag: OccurrenceChange = {
    oldStart: wedDec9.start, oldEnd: wedDec9.end,
    newStart: at(2026, 12, 9, 10, 15), newEnd: at(2026, 12, 9, 10, 45),
  };

  it('"all events": every date moves by the same 75 minutes and the series still starts in April', () => {
    const after = updated(planOccurrenceChange(standup, wedDec9.instanceDate, drag, 'all'));
    expect(after.start_time).toBe('2026-04-20T10:15:00');
    expect(after.end_time).toBe('2026-04-20T10:45:00');
    expect(after.recurrence_days).toBe(standup.recurrence_days);
    const shifted = occurrencesOfRow(standup).map(o =>
      `${stamp(new Date(o.start.getTime() + 75 * 60_000))}-${stamp(new Date(o.end.getTime() + 75 * 60_000))}`);
    expect(spans(after)).toEqual(shifted);
  });

  it('"this event": the row is untouched, the date is skipped and a one-off takes its place', () => {
    const ops = planOccurrenceChange(standup, wedDec9.instanceDate, drag, 'one')!;
    expect(ops.some(o => o.kind === 'update')).toBe(false);
    expect(ops).toContainEqual({ kind: 'skip', id: standup.id, date: wedDec9.instanceDate });
    const create = ops.find(o => o.kind === 'create') as Extract<EventOp, { kind: 'create' }>;
    expect(create.payload).toMatchObject({
      title: 'Standup', is_recurring: false, recurrence_days: '', skipped_dates: '',
      start_time: '2026-12-09T10:15:00', end_time: '2026-12-09T10:45:00',
    });
    expect('id' in create.payload).toBe(false);
  });

  it('"all events" across a day moves the weekday pattern, the start date and the end date by one day', () => {
    const monTue: Event = { ...standup, recurrence_days: '1,3', skipped_dates: '2026-12-02' };
    const mon = occurrencesOfRow(monTue).find(o => localDay(o.start) === '2026-12-07')!;
    const move: OccurrenceChange = {
      oldStart: mon.start, oldEnd: mon.end,
      newStart: at(2026, 12, 8, 9, 0), newEnd: at(2026, 12, 8, 9, 30),
    };
    const after = updated(planOccurrenceChange(monTue, mon.instanceDate, move, 'all'));
    expect(after.recurrence_days).toBe('2,4');
    expect(after.start_time.slice(0, 10)).toBe('2026-04-21');
    expect(after.recurrence_end).toBe('2027-01-01');
    const shifted = occurrencesOfRow(monTue).map(o => {
      const s = new Date(o.start); s.setDate(s.getDate() + 1);
      const e = new Date(o.end); e.setDate(e.getDate() + 1);
      return `${stamp(s)}-${stamp(e)}`;
    });
    expect(spans(after)).toEqual(shifted);
  });
});

describe('resizing one date of a series (CA1)', () => {
  const resize: OccurrenceChange = {
    oldStart: wedDec9.start, oldEnd: wedDec9.end,
    newStart: wedDec9.start, newEnd: at(2026, 12, 9, 10, 0),
  };

  it('"all events": every date ends at 10:00, none spans months', () => {
    const after = updated(planOccurrenceChange(standup, wedDec9.instanceDate, resize, 'all'));
    expect(after.start_time).toBe('2026-04-20T09:00:00');
    expect(after.end_time).toBe('2026-04-20T10:00:00');
    for (const o of occurrencesOfRow(after)) expect(o.end.getTime() - o.start.getTime()).toBe(60 * 60_000);
  });

  it('"this event": only that date gets the longer one-off', () => {
    const ops = planOccurrenceChange(standup, wedDec9.instanceDate, resize, 'one')!;
    const create = ops.find(o => o.kind === 'create') as Extract<EventOp, { kind: 'create' }>;
    expect(create.payload.start_time).toBe('2026-12-09T09:00:00');
    expect(create.payload.end_time).toBe('2026-12-09T10:00:00');
  });
});

describe('per-day times', () => {
  const withFriday: Event = { ...standup, per_day_times: JSON.stringify({ 5: { start: '14:00', end: '15:00' } }) };

  it('"all events" shifts each per-day time by the same amount', () => {
    const after = updated(planOccurrenceChange(withFriday, wedDec9.instanceDate, {
      oldStart: wedDec9.start, oldEnd: wedDec9.end,
      newStart: at(2026, 12, 9, 9, 30), newEnd: at(2026, 12, 9, 10, 0),
    }, 'all'));
    expect(JSON.parse(after.per_day_times!)).toEqual({ 5: { start: '14:30', end: '15:30' } });
  });

  it('"all events" is not offered when a per-day time would leave its day', () => {
    expect(planOccurrenceChange(withFriday, wedDec9.instanceDate, {
      oldStart: wedDec9.start, oldEnd: wedDec9.end,
      newStart: at(2026, 12, 9, 18, 0), newEnd: at(2026, 12, 9, 18, 30),
    }, 'all')).toBeNull();
  });
});

describe('one-off events', () => {
  it('a drag moves the row', () => {
    const after = updated(planOccurrenceChange(dentist, undefined, {
      oldStart: at(2026, 12, 10, 15), oldEnd: at(2026, 12, 10, 16),
      newStart: at(2026, 12, 11, 9), newEnd: at(2026, 12, 11, 10),
    }, 'all'));
    expect([after.start_time, after.end_time]).toEqual(['2026-12-11T09:00:00', '2026-12-11T10:00:00']);
  });

  const allDay: Event = { ...dentist, is_all_day: true, start_time: '2026-12-10T00:00:00', end_time: '2026-12-10T23:59:00' };

  it('an all-day event dragged two days keeps its all-day shape', () => {
    const after = updated(planOccurrenceChange(allDay, undefined, changeFromFC(
      { start: at(2026, 12, 10), end: null, allDay: true },
      { start: at(2026, 12, 12), end: null, allDay: true },
    ), 'all'));
    expect([after.start_time, after.end_time]).toEqual(['2026-12-12T00:00:00', '2026-12-12T23:59:00']);
  });

  it('an all-day event dropped on the grid becomes a timed hour', () => {
    const after = updated(planOccurrenceChange(allDay, undefined, changeFromFC(
      { start: at(2026, 12, 10), end: null, allDay: true },
      { start: at(2026, 12, 10, 14), end: null, allDay: false },
    ), 'all'));
    expect([after.start_time, after.end_time, after.is_all_day]).toEqual(['2026-12-10T14:00:00', '2026-12-10T15:00:00', false]);
  });

  it('a date of a series dropped on the all-day row can only change on its own', () => {
    const change = changeFromFC(
      { start: wedDec9.start, end: wedDec9.end, allDay: false },
      { start: at(2026, 12, 9), end: null, allDay: true },
    );
    expect(planOccurrenceChange(standup, wedDec9.instanceDate, change, 'all')).toBeNull();
    const create = planOccurrenceChange(standup, wedDec9.instanceDate, change, 'one')!
      .find(o => o.kind === 'create') as Extract<EventOp, { kind: 'create' }>;
    expect(create.payload).toMatchObject({ is_all_day: true, start_time: '2026-12-09T00:00:00', end_time: '2026-12-09T23:59:00' });
  });
});

describe('detached copies carry no series or sync identity', () => {
  it('clears recurrence, clock and provider fields', () => {
    const synced: Event = {
      ...standup, external_uid: 'ics-1', actual_start: '2026-12-01T09:00:00', missed_at: '2026-12-01T10:00:00',
      connection_calendar_id: 'cc', external_id: 'g1', external_etag: 'e', last_synced_at: '2026-12-01T00:00:00',
    };
    expect(detachOccurrence(synced, at(2026, 12, 9, 9), at(2026, 12, 9, 10), false)).toMatchObject({
      is_recurring: false, recurrence_end: '', per_day_times: '', external_uid: '',
      actual_start: null, missed_at: null, connection_calendar_id: null, external_id: null, external_etag: null,
    });
  });
});

describe('snooze and delete act on the selected dates', () => {
  it('snoozing a date of a series moves only that date', () => {
    const ops = planSnooze([wedDec9], 1);
    expect(ops).toContainEqual({ kind: 'skip', id: standup.id, date: wedDec9.instanceDate });
    const create = ops.find(o => o.kind === 'create') as Extract<EventOp, { kind: 'create' }>;
    expect(create.payload.start_time).toBe('2026-12-10T09:00:00');
    expect(ops.some(o => o.kind === 'update')).toBe(false);
  });

  it('deleting "this event" skips the date; "all events" deletes the row once', () => {
    const thu = occurrencesOfRow(standup).find(o => localDay(o.start) === '2026-12-10')!;
    expect(planDelete([wedDec9, thu], 'one')).toEqual([
      { kind: 'skip', id: standup.id, date: wedDec9.instanceDate },
      { kind: 'skip', id: standup.id, date: thu.instanceDate },
    ]);
    expect(planDelete([wedDec9, thu], 'all')).toEqual([{ kind: 'delete', event: standup }]);
  });
});
