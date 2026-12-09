// The planners on rows as the API sends them, nulls included. A drag of the
// seeded standup failed live ("Move failed") because the planners had only
// ever seen rows with '' in the fields the API sends as null.

import { describe, expect, it } from 'vitest';
import { toFCEvents } from '../../../lib/eventUtils';
import { localDay, occurrencesOf } from '../occurrences';
import {
  planDelete, planDuplicate, planOccurrenceChange, planSnooze,
  type EventOp, type OccurrenceChange, type RecurrenceScope,
} from '../recurrenceEdit';
import type { Event } from '../../../types';
import { at, wireSprintPlanning, wireStandup } from './fixtures';

const occurrences = (ev: Event) => occurrencesOf(toFCEvents(ev, []));
const stamp = (d: Date) => `${localDay(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const spans = (ev: Event, shiftMin = 0) => occurrences(ev).map(o =>
  `${stamp(new Date(o.start.getTime() + shiftMin * 60_000))}-${stamp(new Date(o.end.getTime() + shiftMin * 60_000))}`);

const wed = occurrences(wireStandup).find(o => localDay(o.start) === '2026-12-09')!;
const sprint = occurrences(wireSprintPlanning)[0]!;
const scopes: RecurrenceScope[] = ['one', 'all'];

/** The measured drag: the standup's Wednesday from 9:00 to 11:00. */
const move: OccurrenceChange = { oldStart: wed.start, oldEnd: wed.end, newStart: at(2026, 12, 9, 11), newEnd: at(2026, 12, 9, 11, 30) };
const resize: OccurrenceChange = { oldStart: wed.start, oldEnd: wed.end, newStart: wed.start, newEnd: at(2026, 12, 9, 10) };

const NAIVE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/**
 * PUT and POST /events/ bind the body to EventBase: title, times and
 * calendar_id are required, every other field is a value or null.
 */
function expectAccepted(row: object) {
  expect(row).toMatchObject({
    title: expect.any(String), start_time: expect.stringMatching(NAIVE), end_time: expect.stringMatching(NAIVE),
    calendar_id: expect.any(Number),
  });
  const bad = Object.entries(row).filter(([, v]) => v !== null && !['string', 'number', 'boolean'].includes(typeof v));
  expect(bad).toEqual([]);
}

/** Every row the plan sends to the backend. */
const bodies = (ops: EventOp[]) => ops.flatMap(op =>
  op.kind === 'update' ? [op.after] : op.kind === 'create' ? [op.payload] : []);

function plan(ev: Event, instanceDate: string | undefined, change: OccurrenceChange, scope: RecurrenceScope): EventOp[] {
  const ops = planOccurrenceChange(ev, instanceDate, change, scope);
  expect(ops).not.toBeNull();
  for (const body of bodies(ops!)) expectAccepted(body);
  return ops!;
}

const updateOf = (ops: EventOp[]) => (ops.find(o => o.kind === 'update') as Extract<EventOp, { kind: 'update' }>).after;
const createOf = (ops: EventOp[]) => (ops.find(o => o.kind === 'create') as Extract<EventOp, { kind: 'create' }>).payload;

describe('a date of a series, as the API sends it', () => {
  it.each(scopes)('a drag with scope "%s" plans writes the backend accepts', scope => {
    plan(wireStandup, wed.instanceDate, move, scope);
  });

  it('"all events" moves every date two hours and leaves unset fields unset', () => {
    const after = updateOf(plan(wireStandup, wed.instanceDate, move, 'all'));
    expect(after).toMatchObject({
      start_time: '2026-12-07T11:00:00', end_time: '2026-12-07T11:30:00',
      recurrence_days: '1,2,3,4,5', recurrence_end: '2027-06-07',
      skipped_dates: null, per_day_times: null, checklist: null, unique_description: null,
    });
    expect(spans(after)).toEqual(spans(wireStandup, 120));
  });

  it('"this event" skips the date and puts a one-off at 11:00', () => {
    const ops = plan(wireStandup, wed.instanceDate, move, 'one');
    expect(ops).toContainEqual({ kind: 'skip', id: 1, date: '2026-12-09' });
    expect(createOf(ops)).toMatchObject({ title: 'Team Standup', is_recurring: false, start_time: '2026-12-09T11:00:00', end_time: '2026-12-09T11:30:00' });
  });

  it.each(scopes)('a resize with scope "%s" ends the date at 10:00', scope => {
    const ops = plan(wireStandup, wed.instanceDate, resize, scope);
    const end = scope === 'all' ? updateOf(ops).end_time : createOf(ops).end_time;
    expect(end).toBe(scope === 'all' ? '2026-12-07T10:00:00' : '2026-12-09T10:00:00');
  });

  it.each(scopes)('delete with scope "%s"', scope => {
    expect(planDelete([wed], scope)).toEqual(scope === 'one'
      ? [{ kind: 'skip', id: 1, date: '2026-12-09' }]
      : [{ kind: 'delete', event: wireStandup }]);
  });

  it('snooze moves only that date a day later', () => {
    const ops = planSnooze([wed], 1);
    bodies(ops).forEach(expectAccepted);
    expect(ops).toContainEqual({ kind: 'skip', id: 1, date: '2026-12-09' });
    expect(createOf(ops).start_time).toBe('2026-12-10T09:00:00');
  });

  it('duplicate copies the date as a one-off', () => {
    const ops = planDuplicate(wed, wed.start, wed.end);
    bodies(ops).forEach(expectAccepted);
    expect(createOf(ops)).toMatchObject({ is_recurring: false, start_time: '2026-12-09T09:00:00' });
  });
});

describe('a one-off event, as the API sends it', () => {
  const drop: OccurrenceChange = { oldStart: sprint.start, oldEnd: sprint.end, newStart: at(2026, 12, 7, 18, 30), newEnd: at(2026, 12, 7, 20, 30) };

  it.each(scopes)('a drag with scope "%s" rewrites only its times', scope => {
    expect(updateOf(plan(wireSprintPlanning, undefined, drop, scope))).toEqual({
      ...wireSprintPlanning, start_time: '2026-12-07T18:30:00', end_time: '2026-12-07T20:30:00',
    });
  });

  it.each(scopes)('delete with scope "%s" deletes the row', scope => {
    expect(planDelete([sprint], scope)).toEqual([{ kind: 'delete', event: wireSprintPlanning }]);
  });

  it('snooze and duplicate plan writes the backend accepts', () => {
    const snoozed = planSnooze([sprint], 1);
    bodies(snoozed).forEach(expectAccepted);
    expect(updateOf(snoozed).start_time).toBe('2026-12-08T10:00:00');
    bodies(planDuplicate(sprint, sprint.start, sprint.end)).forEach(expectAccepted);
  });
});
