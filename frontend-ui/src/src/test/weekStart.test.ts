// HO1 — "Last week" on Home showed the current week every day but Monday.
// Weeks are Monday-based and start at local midnight. The Sunday-night review
// job caches the week that is ending; Home reads that same week the next day.

import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { currentWeekStart, lastFullWeekStart, relativeTime } from '../lib/time';

beforeAll(() => { vi.stubEnv('TZ', 'America/New_York'); });
afterAll(() => { vi.unstubAllEnvs(); });

/** Local wall-clock date and time, for readable expectations. */
const local = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ` +
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

describe('currentWeekStart and lastFullWeekStart', () => {
  it('midweek: this Monday, and the Monday before it', () => {
    const wed = new Date(2026, 11, 9, 15, 0);
    expect(local(currentWeekStart(wed))).toBe('2026-12-07 00:00');
    expect(local(lastFullWeekStart(wed))).toBe('2026-11-30 00:00');
  });

  it('Monday at midnight already belongs to the new week', () => {
    const mon = new Date(2026, 11, 7, 0, 0);
    expect(local(currentWeekStart(mon))).toBe('2026-12-07 00:00');
    expect(local(lastFullWeekStart(mon))).toBe('2026-11-30 00:00');
  });

  it('Sunday is the last day of the week, not the first', () => {
    const sun = new Date(2026, 11, 13, 23, 59);
    expect(local(currentWeekStart(sun))).toBe('2026-12-07 00:00');
    expect(local(lastFullWeekStart(sun))).toBe('2026-11-30 00:00');
  });

  it('the week reviewed on Sunday night is the week Home calls last week on Monday', () => {
    const sundayNight = new Date(2026, 11, 13, 21, 30);
    const mondayMorning = new Date(2026, 11, 14, 8, 0);
    expect(currentWeekStart(sundayNight).getTime()).toBe(lastFullWeekStart(mondayMorning).getTime());
  });

  it('stays on local midnight across a daylight-saving change and a year boundary', () => {
    // US clocks sprang forward on Sun Mar 8 2026.
    const afterDst = new Date(2026, 2, 11, 12, 0);
    expect(local(currentWeekStart(afterDst))).toBe('2026-03-09 00:00');
    expect(local(lastFullWeekStart(afterDst))).toBe('2026-03-02 00:00');

    const newYear = new Date(2027, 0, 1, 9, 0);
    expect(local(currentWeekStart(newYear))).toBe('2026-12-28 00:00');
    expect(local(lastFullWeekStart(newYear))).toBe('2026-12-21 00:00');
  });

  it('defaults to now', () => {
    expect(currentWeekStart().getTime()).toBeLessThanOrEqual(Date.now());
    expect(currentWeekStart().getDay()).toBe(1);
  });
});

describe('relativeTime fallback label', () => {
  const now = new Date(2026, 11, 9, 12, 0);

  it('shows the fallback for a missing or unreadable time', () => {
    expect(relativeTime(null, 'Never')).toBe('Never');
    expect(relativeTime(undefined, 'Not yet')).toBe('Not yet');
    expect(relativeTime('', 'never')).toBe('never');
    expect(relativeTime('soon', 'never')).toBe('never');
    expect(relativeTime(null)).toBe('');
  });

  it('still formats a real time, with or without a fallback', () => {
    const threeMinAgo = new Date(now.getTime() - 3 * 60_000);
    expect(relativeTime(threeMinAgo, 'Never', now)).toBe('3m ago');
    expect(relativeTime(threeMinAgo, now)).toBe('3m ago');
  });
});
