import type { Event } from '../../../types';

export const baseEvent: Event = {
  id: 1,
  title: 'Standup',
  start_time: '2026-04-20T09:00:00',
  end_time: '2026-04-20T09:30:00',
  calendar_id: 1,
  is_recurring: false,
  recurrence_days: '',
  recurrence_end: '',
  description: '',
  unique_description: '',
  reminder_minutes: 0,
  external_uid: '',
  timezone: 'local',
  is_all_day: false,
  skipped_dates: '',
  per_day_times: '',
  checklist: '',
};

/** Weekday standup, 9:00 to 9:30, from Mon 20 Apr 2026 to the end of the year. */
export const standup: Event = {
  ...baseEvent,
  is_recurring: true,
  recurrence_days: '1,2,3,4,5',
  recurrence_end: '2026-12-31',
};

/** Thu 10 Dec 2026, 15:00 to 16:00. */
export const dentist: Event = {
  ...baseEvent,
  id: 2,
  title: 'Dentist',
  start_time: '2026-12-10T15:00:00',
  end_time: '2026-12-10T16:00:00',
};

/** Local Date shorthand: at(2026, 12, 7, 9, 0) is 7 Dec 2026 09:00 local. */
export const at = (y: number, month: number, d: number, h = 0, m = 0) => new Date(y, month - 1, d, h, m);
