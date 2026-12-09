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

/** Fields the API sends that the client type leaves out. */
type WireEvent = Event & { last_modified: string | null; deleted_at: string | null; assignment_id: number | null };

/**
 * The seeded standup as GET /events/ sends it (measured). A field that was
 * never set arrives as null, not ''. Code that reads rows must be tested on
 * this shape: the '' rows above are not what the app receives.
 */
export const wireStandup: WireEvent = {
  id: 1, title: 'Team Standup', start_time: '2026-12-07T09:00:00', end_time: '2026-12-07T09:30:00', calendar_id: 1,
  is_recurring: true, recurrence_days: '1,2,3,4,5', recurrence_end: '2027-06-07',
  description: 'Daily sync with engineering team', unique_description: null,
  reminder_minutes: 5, reminder_source: 'user', external_uid: null, timezone: 'local', is_all_day: false,
  skipped_dates: null, per_day_times: null, checklist: null,
  actual_start: null, actual_end: null, missed_at: null, location: null, travel_time_minutes: null,
  event_type: null, prep_minutes: null, depends_on_event_id: null, depends_offset_minutes: null,
  connection_calendar_id: null, external_id: null, external_etag: null, last_synced_at: null,
  last_modified: null, deleted_at: null, assignment_id: null,
};

/** The seeded one-off Sprint Planning on Mon 7 Dec, 10:00 to 12:00, as the API sends it. */
export const wireSprintPlanning: WireEvent = {
  ...wireStandup, id: 2, title: 'Sprint Planning', start_time: '2026-12-07T10:00:00', end_time: '2026-12-07T12:00:00',
  is_recurring: false, recurrence_days: null, recurrence_end: null,
  description: 'Plan Q2 sprint 8', checklist: '[{"text":"Review backlog","done":true}]',
  reminder_minutes: 15, reminder_source: 'inferred',
};

/** Local Date shorthand: at(2026, 12, 7, 9, 0) is 7 Dec 2026 09:00 local. */
export const at = (y: number, month: number, d: number, h = 0, m = 0) => new Date(y, month - 1, d, h, m);
