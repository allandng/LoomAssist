/**
 * Edits to one date of an event, planned as data.
 *
 * A recurring event is one row that the client expands into dates. A change to
 * one date has two meanings, and the user picks one:
 *   'one'  This event. The row is untouched: its date goes into skipped_dates
 *          and a one-off event takes its place.
 *   'all'  All events. Every date gets the same wall-clock shift the dragged
 *          date got, so the row's start, weekdays, end, skipped dates and
 *          per-day times all move together.
 * A one-off event is its own row and is simply updated.
 *
 * Planners return EventOp lists; eventOps.applyOps runs them and builds undo.
 */
import type { Event, EventCreate } from '../../types';
import { parsePerDayTimes } from '../../lib/eventUtils';
import { toNaiveLocalISO } from '../../lib/time';
import { localDay, type Occurrence } from './occurrences';

/** A wall-clock shift: whole local days, then minutes. Survives DST, unlike a millisecond delta. */
export interface Shift { days: number; minutes: number }

/** One date before and after a drag or resize. `allDay` is where it landed (all-day row or time grid). */
export interface OccurrenceChange {
  oldStart: Date;
  oldEnd: Date;
  newStart: Date;
  newEnd: Date;
  wasAllDay?: boolean;
  allDay?: boolean;
}

export type RecurrenceScope = 'one' | 'all';

export type EventOp =
  | { kind: 'update'; id: number; before: Event; after: Event }
  | { kind: 'create'; payload: EventCreate }
  | { kind: 'delete'; event: Event }
  | { kind: 'skip'; id: number; date: string };

const DAY_MS = 86_400_000;
const MINUTES_PER_DAY = 1440;
const pad2 = (n: number) => String(n).padStart(2, '0');
const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes();

export function shiftBetween(from: Date, to: Date): Shift {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return { days: Math.round((day(to) - day(from)) / DAY_MS), minutes: minuteOfDay(to) - minuteOfDay(from) };
}

export function applyShift(d: Date, s: Shift): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + s.days, d.getHours(), d.getMinutes() + s.minutes, d.getSeconds());
}

function shiftDay(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return localDay(new Date(y, m - 1, d + days));
}

function shiftDayList(raw: string, days: number): string {
  return raw.split(',').filter(Boolean).map(d => shiftDay(d, days)).join(',');
}

const weekday = (dow: number, days: number) => (((dow + days) % 7) + 7) % 7;

function shiftWeekdays(raw: string, days: number): string {
  const out = new Set(raw.split(',').filter(Boolean).map(n => weekday(Number(n), days)));
  return [...out].sort((a, b) => a - b).join(',');
}

const toMinutes = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const toHM = (min: number) => `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;

/** Start and end for a row, as the backend stores them. All-day rows span 00:00 to 23:59 of one day. */
function rowTimes(start: Date, end: Date, allDay: boolean): Pick<Event, 'start_time' | 'end_time'> {
  if (allDay) return { start_time: `${localDay(start)}T00:00:00`, end_time: `${localDay(start)}T23:59:00` };
  return { start_time: toNaiveLocalISO(start), end_time: toNaiveLocalISO(end) };
}

/** A one-off event for a single date, cut loose from its series and from any provider or clock state. */
export function detachOccurrence(ev: Event, start: Date, end: Date, allDay: boolean): EventCreate {
  const { id: _id, ...rest } = ev;
  return {
    ...rest,
    ...rowTimes(start, end, allDay),
    is_all_day: allDay,
    is_recurring: false,
    recurrence_days: '',
    recurrence_end: '',
    skipped_dates: '',
    per_day_times: '',
    external_uid: '',
    actual_start: null,
    actual_end: null,
    missed_at: null,
    connection_calendar_id: null,
    external_id: null,
    external_etag: null,
    last_synced_at: null,
  };
}

/** The series row after every date moves by the same shifts. Null when the row can't express that. */
export function shiftSeries(ev: Event, startShift: Shift, endShift: Shift): Event | null {
  const start = new Date(ev.start_time);
  const end = new Date(ev.end_time);
  const startMinute = minuteOfDay(start) + startShift.minutes;
  if (startMinute < 0 || startMinute >= MINUTES_PER_DAY) return null;
  const newStart = applyShift(start, startShift);
  const newEnd = applyShift(end, endShift);
  if (newEnd <= newStart) return null;

  let perDayTimes = ev.per_day_times;
  const perDay = parsePerDayTimes(ev.per_day_times);
  if (Object.keys(perDay).length > 0) {
    if (endShift.days !== startShift.days) return null;
    const out: Record<number, { start: string; end: string }> = {};
    for (const [dow, t] of Object.entries(perDay)) {
      const s = toMinutes(t.start) + startShift.minutes;
      const e = toMinutes(t.end) + endShift.minutes;
      if (s < 0 || e >= MINUTES_PER_DAY || e <= s) return null;
      out[weekday(Number(dow), startShift.days)] = { start: toHM(s), end: toHM(e) };
    }
    perDayTimes = JSON.stringify(out);
  }

  return {
    ...ev,
    start_time: toNaiveLocalISO(newStart),
    end_time: toNaiveLocalISO(newEnd),
    recurrence_days: shiftWeekdays(ev.recurrence_days, startShift.days),
    recurrence_end: ev.recurrence_end ? shiftDay(ev.recurrence_end, startShift.days) : ev.recurrence_end,
    skipped_dates: shiftDayList(ev.skipped_dates, startShift.days),
    per_day_times: perDayTimes,
  };
}

/** The start, end and all-day flag FullCalendar reports for an event before or after a drop. */
export interface FCSpan { start: Date | null; end: Date | null; allDay: boolean }

const HOUR_MS = 3_600_000;
const fallbackEnd = (start: Date, allDay: boolean) => new Date(start.getTime() + (allDay ? DAY_MS : HOUR_MS));

/**
 * A drop or resize as an OccurrenceChange. FullCalendar leaves `end` null for
 * all-day events without one; a missing end keeps the old length, or takes a
 * day (all-day) or an hour (timed) when the event changed rows.
 */
export function changeFromFC(before: FCSpan, after: FCSpan): OccurrenceChange {
  const oldStart = before.start!;
  const oldEnd = before.end ?? fallbackEnd(oldStart, before.allDay);
  const newStart = after.start!;
  const newEnd = after.end
    ?? (after.allDay !== before.allDay
      ? fallbackEnd(newStart, after.allDay)
      : new Date(newStart.getTime() + (oldEnd.getTime() - oldStart.getTime())));
  return { oldStart, oldEnd, newStart, newEnd, wasAllDay: before.allDay, allDay: after.allDay };
}

function moveRow(ev: Event, change: OccurrenceChange): Event {
  const landedAllDay = change.allDay ?? ev.is_all_day;
  if (landedAllDay !== (change.wasAllDay ?? ev.is_all_day)) {
    return { ...ev, ...rowTimes(change.newStart, change.newEnd, landedAllDay), is_all_day: landedAllDay };
  }
  return {
    ...ev,
    start_time: toNaiveLocalISO(applyShift(new Date(ev.start_time), shiftBetween(change.oldStart, change.newStart))),
    end_time: toNaiveLocalISO(applyShift(new Date(ev.end_time), shiftBetween(change.oldEnd, change.newEnd))),
  };
}

/**
 * The writes for a drag or resize of one date. `instanceDate` is set for a date
 * of a series. Null when the scope can't apply (see shiftSeries), so the caller
 * offers only "this event".
 */
export function planOccurrenceChange(
  ev: Event, instanceDate: string | undefined, change: OccurrenceChange, scope: RecurrenceScope,
): EventOp[] | null {
  if (!ev.is_recurring || !instanceDate) return [{ kind: 'update', id: ev.id, before: ev, after: moveRow(ev, change) }];
  const landedAllDay = change.allDay ?? false;
  if (scope === 'one') {
    return [
      { kind: 'create', payload: detachOccurrence(ev, change.newStart, change.newEnd, landedAllDay) },
      { kind: 'skip', id: ev.id, date: instanceDate },
    ];
  }
  if (landedAllDay !== (change.wasAllDay ?? false)) return null;
  const after = shiftSeries(ev, shiftBetween(change.oldStart, change.newStart), shiftBetween(change.oldEnd, change.newEnd));
  return after ? [{ kind: 'update', id: ev.id, before: ev, after }] : null;
}

/** A copy of one date as a one-off event. */
export function planDuplicate(o: Pick<Occurrence, 'event' | 'allDay'>, start: Date, end: Date): EventOp[] {
  return [{ kind: 'create', payload: detachOccurrence(o.event, start, end, o.allDay) }];
}

/** Push the selected dates `days` later. A date of a series moves on its own ("this event"). */
export function planSnooze(occurrences: Occurrence[], days: number): EventOp[] {
  const shift: Shift = { days, minutes: 0 };
  return occurrences.flatMap((o): EventOp[] => {
    if (o.event.is_recurring && o.instanceDate) {
      return [
        // An all-day series draws its dates on the time grid; the moved date stays all-day.
        { kind: 'create', payload: detachOccurrence(o.event, applyShift(o.start, shift), applyShift(o.end, shift), o.allDay || o.event.is_all_day) },
        { kind: 'skip', id: o.event.id, date: o.instanceDate },
      ];
    }
    return [{ kind: 'update', id: o.event.id, before: o.event, after: moveRow(o.event, {
      oldStart: o.start, oldEnd: o.end, newStart: applyShift(o.start, shift), newEnd: applyShift(o.end, shift),
    }) }];
  });
}

/** Delete the selected dates. 'one' skips a series' dates; 'all' deletes each series row once. */
export function planDelete(occurrences: Occurrence[], scope: RecurrenceScope): EventOp[] {
  const deleted = new Set<number>();
  const ops: EventOp[] = [];
  for (const o of occurrences) {
    if (o.event.is_recurring && o.instanceDate && scope === 'one') {
      ops.push({ kind: 'skip', id: o.event.id, date: o.instanceDate });
    } else if (!deleted.has(o.event.id)) {
      deleted.add(o.event.id);
      ops.push({ kind: 'delete', event: o.event });
    }
  }
  return ops;
}
