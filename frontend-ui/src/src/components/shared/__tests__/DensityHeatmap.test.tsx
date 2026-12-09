import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DensityHeatmap } from '../DensityHeatmap';
import styles from '../DensityHeatmap.module.css';
import type { Event } from '../../../types';
import { THEMES, bodyTokens, contrast, readSource, withTokens } from '../../../styles/__tests__/themeCascade';

const base: Event = {
  id: 1,
  title: 'Standup',
  start_time: '2026-11-16T09:00:00',
  end_time: '2026-11-16T09:15:00',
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

/** Mondays and Wednesdays from Mon 16 Nov 2026, with a prep block that is not an event. */
const lecture: Event = {
  ...base,
  is_recurring: true,
  recurrence_days: '1,3',
  recurrence_end: '2026-12-31',
  event_type: 'lecture',
  prep_minutes: 15,
};
const oneOff: Event = { ...base, id: 2, start_time: '2026-11-20T10:00:00', end_time: '2026-11-20T11:00:00' };
const allDay: Event = { ...base, id: 3, is_all_day: true, start_time: '2026-11-21T00:00:00', end_time: '2026-11-21T23:59:00' };

const label = (month: number, day: number) =>
  new Date(2026, month, day).toLocaleDateString([], { month: 'short', day: 'numeric' });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 9, 12));   // Wednesday 9 Dec 2026
});
afterEach(() => vi.useRealTimers());

describe('DensityHeatmap counts every occurrence', () => {
  it('trailing 12 weeks shows each date of a recurring series, once per day', () => {
    render(<DensityHeatmap events={[lecture, oneOff, allDay]} range="trailing12w" />);
    const days = [[10, 16], [10, 18], [10, 20], [10, 21], [10, 23], [10, 25], [10, 30], [11, 2], [11, 7]];
    for (const [m, d] of days) expect(screen.getByRole('button', { name: `${label(m, d)}: 1 event` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${label(11, 9)}: 1 event (today)` })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${label(10, 17)}: 0 events` })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /: 1 event/ })).toHaveLength(days.length + 1);
  });

  it('month view shows each date of a recurring series', () => {
    render(<DensityHeatmap events={[lecture]} />);
    const days = [2, 7, 9, 14, 16, 21, 23, 28, 30];
    expect(screen.getAllByRole('button', { name: /: 1 event/ }).map(b => b.textContent)).toEqual(days.map(String));
  });

  it('draws a one-event day above empty beside a busy day', () => {
    const busy = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ ...base, id: 10 + i, start_time: '2026-12-08T09:00:00' }));
    render(<DensityHeatmap events={[...busy, { ...base, id: 20, start_time: '2026-12-07T09:00:00' }]} />);
    expect(screen.getByRole('button', { name: `${label(11, 7)}: 1 event` })).toHaveClass(styles.hmL1);
    expect(screen.getByRole('button', { name: `${label(11, 8)}: 9 events` })).toHaveClass(styles.hmL4);
  });
});

describe('DensityHeatmap levels', () => {
  const tokens = readSource('../../../styles/tokens.css', import.meta.url);
  const css = readSource('../DensityHeatmap.module.css', import.meta.url).replace(/\/\*[\s\S]*?\*\//g, '');

  for (const theme of THEMES) {
    it(`day numbers read at 4.5:1 on every level in ${theme}`, () => {
      const t = bodyTokens(tokens, theme);
      const ratios = [0, 1, 2, 3, 4].map(n => {
        const rule = new RegExp(`\\.hmL${n}\\s*\\{([^}]*)\\}`).exec(css)![1];
        const prop = (name: string) => withTokens(new RegExp(`(?:^|;)\\s*${name}:\\s*([^;]+)`).exec(rule)![1].trim(), t);
        return contrast(prop('color'), prop('background'), t['--bg-panel']);
      });
      expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
