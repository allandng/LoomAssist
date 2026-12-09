import type { EventInput } from '@fullcalendar/core';
import type { Event, Calendar } from '../types';
import { DEFAULT_TIMELINE_COLOR } from './colors';
import { toNaiveLocalISO } from './time';

/** Build a CSS color for a FullCalendar event based on its timeline. */
export function timelineColor(timelines: Calendar[], calendarId: number): string {
  return timelines.find(t => t.id === calendarId)?.color ?? DEFAULT_TIMELINE_COLOR;
}

/** Resolve the title for a specific occurrence (unique_description has per-occurrence notes, not title overrides — so title is always event.title). */
export function occurrenceTitle(event: Event): string {
  return event.title;
}

/** Parse per_day_times JSON silently, returns {} on malformed input. */
export function parsePerDayTimes(raw: string | null | undefined): Record<number, { start: string; end: string }> {
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

/** Parse checklist JSON silently. Items prefixed with `📖 ` are flagged
 *  isReading (no schema change — Option A from features 3D). */
export function parseChecklist(raw: string | null | undefined): Array<{ text: string; done: boolean; isReading?: boolean }> {
  if (!raw) return [];
  try {
    const items = JSON.parse(raw) as Array<{ text: string; done: boolean }>;
    return items.map(it => ({
      text: it.text,
      done: it.done,
      isReading: typeof it.text === 'string' && it.text.trimStart().startsWith('📖'),
    }));
  } catch { return []; }
}

/** The event has a checklist item. The "Has checklist" filter and its count both ask this. */
export function hasChecklist(event: Event): boolean {
  return parseChecklist(event.checklist).length > 0;
}

/** Parse comma-sep YYYY-MM-DD skipped_dates. */
function parseSkipped(raw: string | null): Set<string> {
  return new Set(raw ? raw.split(',').filter(Boolean) : []);
}

/** Advance a Date by one day in place. */
function addDay(d: Date): void {
  d.setDate(d.getDate() + 1);
}

/** Local YYYY-MM-DD. */
function toDateStr(d: Date): string {
  return toNaiveLocalISO(d).slice(0, 10);
}

/**
 * Convert a backend Event into one or more FullCalendar EventInput objects.
 * Handles all-day, recurring (including per-day times + skipped dates), and regular events.
 */
export function toFCEvents(event: Event, timelines: Calendar[]): EventInput[] {
  const color = timelineColor(timelines, event.calendar_id);
  const timelineName = timelines.find(t => t.id === event.calendar_id)?.name ?? '';
  const props = { event, timelineColor: color, timelineName };

  // The pill (CalendarPage EventPill) owns every color via `--tl`; FC's own
  // event box stays transparent so no literal hue leaks past the theme tokens.
  const base: Partial<EventInput> = {
    title: event.title,
    extendedProps: props,
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    classNames: ['loom-event'],
  };

  // Non-recurring
  if (!event.is_recurring) {
    if (event.is_all_day) {
      return [{
        ...base,
        id: String(event.id),
        start: event.start_time.split('T')[0],
        allDay: true,
      }];
    }
    const out: EventInput[] = [{
      ...base,
      id: String(event.id),
      start: event.start_time,
      end: event.end_time,
    }];
    if (event.event_type === 'lecture' && event.prep_minutes && event.prep_minutes > 0) {
      const occStart = new Date(event.start_time);
      const prepStart = new Date(occStart.getTime() - event.prep_minutes * 60_000);
      out.push({
        ...base,
        id: `${event.id}_prep`,
        start: prepStart.toISOString(),
        end: occStart.toISOString(),
        classNames: ['loom-event', 'loom-prep-block'],
        extendedProps: { ...props, isPrepBlock: true },
        editable: false,
      });
    }
    return out;
  }

  // Recurring
  const days = event.recurrence_days
    ? event.recurrence_days.split(',').map(Number).filter(n => !isNaN(n))
    : [];
  if (days.length === 0) return [];

  const skipped = parseSkipped(event.skipped_dates);
  const perDay = parsePerDayTimes(event.per_day_times);
  const maxDate = event.recurrence_end ? new Date(event.recurrence_end + 'T23:59:59') : null;

  const startDT = new Date(event.start_time);
  const endDT   = new Date(event.end_time);
  const durationMs = endDT.getTime() - startDT.getTime();

  const fallback = new Date(startDT);
  fallback.setFullYear(fallback.getFullYear() + 1);
  const limit = maxDate ?? fallback;

  const results: EventInput[] = [];
  const cursor = new Date(startDT);
  cursor.setHours(0, 0, 0, 0);

  // Start from the event's actual start date
  const originDate = new Date(startDT);
  originDate.setHours(0, 0, 0, 0);

  while (cursor <= limit) {
    const dow = cursor.getDay();
    if (days.includes(dow) && cursor >= originDate) {
      const dateStr = toDateStr(cursor);
      if (event.is_all_day && !skipped.has(dateStr)) {
        results.push({
          ...base,
          id: `${event.id}_${dateStr}`,
          start: dateStr,
          allDay: true,
          extendedProps: { ...props, instanceDate: dateStr },
        });
      } else if (!skipped.has(dateStr)) {
        const dayTimes = perDay[dow];
        let occStart: Date, occEnd: Date;

        if (dayTimes) {
          const [sh, sm] = dayTimes.start.split(':').map(Number);
          const [eh, em] = dayTimes.end.split(':').map(Number);
          occStart = new Date(cursor);
          occStart.setHours(sh, sm, 0, 0);
          occEnd = new Date(cursor);
          occEnd.setHours(eh, em, 0, 0);
        } else {
          occStart = new Date(cursor);
          occStart.setHours(startDT.getHours(), startDT.getMinutes(), 0, 0);
          occEnd = new Date(occStart.getTime() + durationMs);
        }

        results.push({
          ...base,
          id: `${event.id}_${dateStr}`,
          start: occStart.toISOString(),
          end: occEnd.toISOString(),
          extendedProps: { ...props, instanceDate: dateStr },
        });

        if (event.event_type === 'lecture' && event.prep_minutes && event.prep_minutes > 0) {
          const prepStart = new Date(occStart.getTime() - event.prep_minutes * 60_000);
          results.push({
            ...base,
            id: `${event.id}_${dateStr}_prep`,
            start: prepStart.toISOString(),
            end: occStart.toISOString(),
            classNames: ['loom-event', 'loom-prep-block'],
            extendedProps: { ...props, instanceDate: dateStr, isPrepBlock: true },
            editable: false,
          });
        }
      }
    }
    addDay(cursor);
  }

  return results;
}

/**
 * Convert all events to FullCalendar format, skipping hidden timelines. The
 * checklist and recurring filters judge the row; "this week" judges each date,
 * so callers apply it to the result (calendar/occurrences keepThisWeek).
 */
export function buildFCEvents(
  events: Event[],
  timelines: Calendar[],
  hiddenIds: Set<number>,
  activeFilters: Set<string>,
): EventInput[] {
  return events
    .filter(ev => !hiddenIds.has(ev.calendar_id))
    .filter(ev => {
      if (activeFilters.has('checklist') && !hasChecklist(ev)) return false;
      if (activeFilters.has('recurring') && !ev.is_recurring) return false;
      return true;
    })
    .flatMap(ev => toFCEvents(ev, timelines));
}

/** Render description with @mention and link highlighting (returns HTML string). */
export function renderDescription(desc: string): string {
  if (!desc) return '';
  const escMap: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  let html = desc.replace(/[&<>"']/g, c => escMap[c]);
  // @[EventName] mentions
  html = html.replace(/@\[([^\]]+)\]/g, (_, name) =>
    `<mark class="loom-mention">@${name}</mark>`
  );
  // [Link Text](url)
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_, text, url) =>
    `<a href="${url}" target="_blank" rel="noopener">${text}</a>`
  );
  // bare https?:// URLs
  html = html.replace(/(https?:\/\/[^\s<>"]+)/g, (_, url) =>
    `<a href="${url}" target="_blank" rel="noopener">${url}</a>`
  );
  return html;
}

/** ISO week string "YYYY-Www" for a given date — used to deduplicate the Monday review trigger. */
export function getISOWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
