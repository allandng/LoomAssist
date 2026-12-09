import type { EventInput } from '@fullcalendar/core';
import type { Event } from '../../types';
import { hasChecklist } from '../../lib/eventUtils';

/**
 * One date an event happens on. A one-off event has one occurrence; a recurring
 * row (one database row) has one per date, expanded by lib/eventUtils toFCEvents.
 */
export interface Occurrence {
  /** FullCalendar id: "12" for a one-off, "12_2026-12-07" for a date of a series. */
  id: string;
  /** The database row. For a series this is the master row. */
  event: Event;
  /** Set on every date of a series. The key `skipped_dates` uses. */
  instanceDate?: string;
  start: Date;
  end: Date;
  allDay: boolean;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Local YYYY-MM-DD. */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** A FullCalendar start or end value as a Date. A date-only string is local midnight, not UTC midnight. */
export function parseFCDate(v: EventInput['start']): Date | null {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const d = new Date(v as string | number);
  return isNaN(d.getTime()) ? null : d;
}

/** The occurrences in a list of FullCalendar inputs. Prep blocks are not occurrences. */
export function occurrencesOf(inputs: EventInput[]): Occurrence[] {
  const out: Occurrence[] = [];
  for (const input of inputs) {
    const props = input.extendedProps ?? {};
    if (props.isPrepBlock) continue;
    const start = parseFCDate(input.start);
    if (!start) continue;
    const allDay = !!input.allDay;
    const end = parseFCDate(input.end)
      ?? new Date(start.getFullYear(), start.getMonth(), start.getDate() + (allDay ? 1 : 0), start.getHours(), start.getMinutes() + (allDay ? 0 : 30));
    out.push({
      id: String(input.id),
      event: props.event as Event,
      instanceDate: props.instanceDate as string | undefined,
      start,
      end,
      allDay,
    });
  }
  return out;
}

/** `occ` with a fresher copy of its row. Without a date, the row's own first date stands in. */
export function occurrenceWithRow(ev: Event, occ: Occurrence | null): Occurrence {
  if (occ) return { ...occ, event: ev };
  return { id: String(ev.id), event: ev, start: new Date(ev.start_time), end: new Date(ev.end_time), allDay: !!ev.is_all_day };
}

/** The week the grid shows for `now`: Sunday 00:00 local to the next Sunday. */
export function weekRange(now: Date): { start: Date; end: Date } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  return { start, end };
}

function startsWithin(start: Date | null, range: { start: Date; end: Date }): boolean {
  return !!start && start >= range.start && start < range.end;
}

/** Keep the FullCalendar inputs that start in the week of `now`, judged per occurrence. */
export function keepThisWeek(inputs: EventInput[], now: Date): EventInput[] {
  const range = weekRange(now);
  return inputs.filter(i => startsWithin(parseFCDate(i.start), range));
}

/** Badge counts beside the panel filters. Series for checklist and recurring, dates for this week. */
export function filterCounts(events: Event[], occurrences: Occurrence[], now: Date): Record<'checklist' | 'recurring' | 'thisweek', number> {
  const range = weekRange(now);
  return {
    checklist: events.filter(hasChecklist).length,
    recurring: events.filter(e => e.is_recurring).length,
    thisweek: occurrences.filter(o => startsWithin(o.start, range)).length,
  };
}

/** Occurrences per local day, with a count per timeline (mini calendar and year view dots). */
export function densityByDay(occurrences: Occurrence[]): Map<string, Record<number, number>> {
  const map = new Map<string, Record<number, number>>();
  for (const o of occurrences) {
    const ds = localDay(o.start);
    const byCal = map.get(ds) ?? {};
    byCal[o.event.calendar_id] = (byCal[o.event.calendar_id] ?? 0) + 1;
    map.set(ds, byCal);
  }
  return map;
}
