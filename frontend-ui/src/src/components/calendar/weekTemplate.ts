import type { TimeBlockDef } from '../../types';
import type { Occurrence } from './occurrences';

const pad2 = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

export function templateWeek(view: { type: string; activeStart: Date; activeEnd: Date }, current: Date): { start: Date; end: Date } {
  if (/week/i.test(view.type)) return { start: new Date(view.activeStart), end: new Date(view.activeEnd) };
  const start = new Date(current.getFullYear(), current.getMonth(), current.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { start, end };
}

export function weekTemplateBlocks(occurrences: Occurrence[], week: { start: Date; end: Date }): TimeBlockDef[] {
  return occurrences
    .filter(o => o.start >= week.start && o.start < week.end && !o.allDay)
    .map(({ event: e, start, end }) => ({
      title: e.title,
      day_of_week: ((start.getDay() + 6) % 7) + 1,
      start_time: hhmm(start),
      end_time: hhmm(end),
      calendar_id: e.calendar_id,
    }));
}
