import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { toFCEvents } from '../lib/eventUtils';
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
