// X1 — the backend stores and compares event times as naive local ISO
// ("YYYY-MM-DDTHH:mm:ss"). A UTC "Z" string sent by drag, quick create or the
// scheduler makes find-free return 500, so every sender converts on the way out.
//
// TZ is pinned to a +05:30 zone so a converter that merely strips the "Z"
// (keeping the UTC wall clock) fails these expectations.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { toNaiveLocalISO } from '../lib/time';
import * as api from '../api';
import type { EventCreate } from '../types';

beforeAll(() => { vi.stubEnv('TZ', 'Asia/Kolkata'); });
afterAll(() => { vi.unstubAllEnvs(); });

// 15:30 UTC is 21:00 in Kolkata; 16:45 UTC is 22:15.
const START_Z = '2026-12-09T15:30:00.000Z';
const END_Z = '2026-12-09T16:45:00.000Z';
const START_LOCAL = '2026-12-09T21:00:00';
const END_LOCAL = '2026-12-09T22:15:00';

describe('toNaiveLocalISO', () => {
  it('converts a UTC string to the same instant in local wall-clock time', () => {
    expect(toNaiveLocalISO(START_Z)).toBe(START_LOCAL);
  });

  it('converts an explicit offset to local time, crossing midnight', () => {
    // 23:00 at -05:00 is 04:00 UTC next day, 09:30 in Kolkata.
    expect(toNaiveLocalISO('2026-12-09T23:00:00-05:00')).toBe('2026-12-10T09:30:00');
  });

  it('formats a Date in local time', () => {
    expect(toNaiveLocalISO(new Date(Date.UTC(2026, 11, 9, 15, 30)))).toBe(START_LOCAL);
  });

  it('leaves naive and date-only strings on the same wall clock', () => {
    expect(toNaiveLocalISO('2026-12-09T09:00:00')).toBe('2026-12-09T09:00:00');
    expect(toNaiveLocalISO('2026-12-09T00:00:00')).toBe('2026-12-09T00:00:00');
    expect(toNaiveLocalISO('2026-12-09')).toBe('2026-12-09');
    // A datetime-local input value gains seconds, not a shift.
    expect(toNaiveLocalISO('2026-12-09T09:00')).toBe('2026-12-09T09:00:00');
  });

  it('returns unparseable input unchanged for the backend to reject', () => {
    expect(toNaiveLocalISO('soon')).toBe('soon');
  });
});

describe('api senders convert event times and windows to naive local', () => {
  let bodies: unknown[];

  beforeEach(() => {
    bodies = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      bodies.push(init?.body ? JSON.parse(String(init.body)) : undefined);
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  const lastBody = () => bodies[bodies.length - 1] as Record<string, unknown>;

  const event: EventCreate = {
    title: 'Standup', start_time: START_Z, end_time: END_Z, calendar_id: 1,
    is_recurring: true, recurrence_days: '1,3', recurrence_end: '2027-01-31',
    description: '', unique_description: '', reminder_minutes: 10, external_uid: '',
    timezone: 'local', is_all_day: false, skipped_dates: '', per_day_times: '', checklist: '',
  };

  it('createEvent', async () => {
    await api.createEvent(event);
    expect(lastBody()).toMatchObject({ start_time: START_LOCAL, end_time: END_LOCAL, recurrence_end: '2027-01-31' });
  });

  it('createEvent keeps an all-day event on its date', async () => {
    await api.createEvent({ ...event, is_all_day: true, start_time: '2026-12-09T00:00:00', end_time: '2026-12-09T23:59:59' });
    expect(lastBody()).toMatchObject({ start_time: '2026-12-09T00:00:00', end_time: '2026-12-09T23:59:59' });
  });

  it('updateEvent, and leaves absent times absent', async () => {
    await api.updateEvent(7, { start_time: START_Z, end_time: END_Z });
    expect(lastBody()).toEqual({ start_time: START_LOCAL, end_time: END_LOCAL });
    await api.updateEvent(7, { title: 'Renamed' });
    expect(lastBody()).toEqual({ title: 'Renamed' });
  });

  it('checkConflicts', async () => {
    await api.checkConflicts({ start_time: START_Z, end_time: END_Z, calendar_id: 1 });
    expect(lastBody()).toMatchObject({ start_time: START_LOCAL, end_time: END_LOCAL });
  });

  it('findFreeSlots', async () => {
    await api.findFreeSlots({ window_start: START_Z, window_end: END_Z, duration_minutes: 30 });
    expect(lastBody()).toMatchObject({ window_start: START_LOCAL, window_end: END_LOCAL, duration_minutes: 30 });
  });

  it('runAutopilot', async () => {
    await api.runAutopilot({ window_start: START_Z, window_end: END_Z });
    expect(lastBody()).toMatchObject({ window_start: START_LOCAL, window_end: END_LOCAL });
  });

  it('scheduleInboxItem', async () => {
    await api.scheduleInboxItem(3, START_Z, END_Z, 1);
    expect(lastBody()).toEqual({ start: START_LOCAL, end: END_LOCAL, calendar_id: 1 });
  });

  it('resolveConflict', async () => {
    await api.resolveConflict({ event: { title: 'x', start_time: START_Z, end_time: END_Z, calendar_id: 1 }, conflicts: [] });
    expect(lastBody().event).toMatchObject({ start_time: START_LOCAL, end_time: END_LOCAL });
  });

  it('analyzeSchedule and detectExamClusters', async () => {
    await api.analyzeSchedule([{ title: 'x', start_time: START_Z, end_time: END_Z }]);
    expect(lastBody().events).toEqual([{ title: 'x', start_time: START_LOCAL, end_time: END_LOCAL }]);
    await api.detectExamClusters([{ title: 'x', start_time: START_Z, end_time: END_Z }]);
    expect(lastBody().events).toEqual([{ title: 'x', start_time: START_LOCAL, end_time: END_LOCAL }]);
  });

  it('confirmStudyBlocks', async () => {
    await api.confirmStudyBlocks([{ title: 'Study', start_time: START_Z, end_time: END_Z, description: '', calendar_id: 1 }]);
    expect(bodies[bodies.length - 1]).toEqual([{ title: 'Study', start_time: START_LOCAL, end_time: END_LOCAL, description: '', calendar_id: 1 }]);
  });

  it('saveApprovedEvents', async () => {
    await api.saveApprovedEvents([{ title: 'Midterm', date: '2026-12-09', start_time: START_Z, end_time: END_Z }]);
    expect(lastBody().events).toEqual([{ title: 'Midterm', date: '2026-12-09', start_time: START_LOCAL, end_time: END_LOCAL }]);
  });

  it('recordPomodoroSession buckets by the local hour', async () => {
    await api.recordPomodoroSession({ completed_at: START_Z, duration_minutes: 25, mode: 'work' });
    expect(lastBody()).toMatchObject({ completed_at: START_LOCAL });
  });
});
