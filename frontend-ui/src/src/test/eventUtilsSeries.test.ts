import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toFCEvents } from '../lib/eventUtils';
import { occurrencesOf } from '../components/calendar/occurrences';
import { planSnooze, type EventOp } from '../components/calendar/recurrenceEdit';
import type { Event } from '../types';

// East of UTC, local midnight is the previous day in UTC, so a date built from
// toISOString() lands a day early. Every Date below is made after this switch.
declare const process: { env: Record<string, string | undefined> };
const savedTZ = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Asia/Tokyo'; });
afterAll(() => { if (savedTZ === undefined) delete process.env.TZ; else process.env.TZ = savedTZ; });

const base: Event = {
  id: 5,
  title: 'Seminar',
  start_time: '2026-12-07T09:00:00',
  end_time: '2026-12-07T10:00:00',
  calendar_id: 1,
  is_recurring: true,
  recurrence_days: '1',
  recurrence_end: '2026-12-21',
  description: '',
  unique_description: '',
  reminder_minutes: 0,
  external_uid: '',
  timezone: 'local',
  is_all_day: false,
  skipped_dates: '2026-12-14',
  per_day_times: '',
  checklist: '',
};

describe('a series is keyed by its local dates', () => {
  it('names each Monday by its own date and skips the skipped one', () => {
    const out = toFCEvents(base, []);
    expect(out.map(o => o.id)).toEqual(['5_2026-12-07', '5_2026-12-21']);
    expect(out.map(o => o.extendedProps?.instanceDate)).toEqual(['2026-12-07', '2026-12-21']);
  });
});

describe('a repeating all-day event', () => {
  const holiday: Event = {
    ...base, is_all_day: true, skipped_dates: '',
    start_time: '2026-12-07T00:00:00', end_time: '2026-12-07T23:59:00',
  };

  it('draws every date in the all-day row', () => {
    const out = toFCEvents(holiday, []);
    expect(out.map(o => [o.start, o.allDay, o.extendedProps?.instanceDate])).toEqual([
      ['2026-12-07', true, '2026-12-07'],
      ['2026-12-14', true, '2026-12-14'],
      ['2026-12-21', true, '2026-12-21'],
    ]);
  });

  it('a date snoozed a day stays all-day', () => {
    const [first] = occurrencesOf(toFCEvents(holiday, []));
    const create = planSnooze([first], 1).find(o => o.kind === 'create') as Extract<EventOp, { kind: 'create' }>;
    expect(create.payload).toMatchObject({ is_all_day: true, start_time: '2026-12-08T00:00:00', end_time: '2026-12-08T23:59:00' });
  });
});
