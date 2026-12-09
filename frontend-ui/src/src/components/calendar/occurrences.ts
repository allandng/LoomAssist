import type { EventInput } from '@fullcalendar/core';
import type { Event } from '../../types';
import { hasChecklist } from '../../lib/eventUtils';

export interface Occurrence {
  id: string;
  event: Event;
  instanceDate?: string;
  start: Date;
  end: Date;
  allDay: boolean;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function localDay(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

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

export function occurrenceWithRow(ev: Event, occ: Occurrence | null): Occurrence {
  if (occ) return { ...occ, event: ev };
  return { id: String(ev.id), event: ev, start: new Date(ev.start_time), end: new Date(ev.end_time), allDay: !!ev.is_all_day };
}

export function weekRange(now: Date): { start: Date; end: Date } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  return { start, end };
}

function startsWithin(start: Date | null, range: { start: Date; end: Date }): boolean {
  return !!start && start >= range.start && start < range.end;
}

export function keepThisWeek(inputs: EventInput[], now: Date): EventInput[] {
  const range = weekRange(now);
  return inputs.filter(i => startsWithin(parseFCDate(i.start), range));
}

export function filterCounts(events: Event[], occurrences: Occurrence[], now: Date): Record<'checklist' | 'recurring' | 'thisweek', number> {
  const range = weekRange(now);
  return {
    checklist: events.filter(hasChecklist).length,
    recurring: events.filter(e => e.is_recurring).length,
    thisweek: occurrences.filter(o => startsWithin(o.start, range)).length,
  };
}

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
