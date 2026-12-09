import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe, makeEvent } from './fixtures';
import type { Event } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
  checkConflicts: vi.fn(async () => ({ conflicts: [] })),
  updateEvent: vi.fn(async (_id: number, p: Partial<Event>) => ({ event: { ...makeEvent(), ...p }, conflicts: [] })),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import { updateEvent } from '../../../api';

// Mon + Wed class at 09:00-09:30, Monday moved to 11:00-12:15.
const series = makeEvent({
  id: 1, title: 'Lecture', is_recurring: true, recurrence_days: '1,3',
  start_time: '2026-04-20T09:00:00', end_time: '2026-04-20T09:30:00',
  per_day_times: JSON.stringify({ 1: { start: '11:00', end: '12:15' } }),
});

async function open(ev: Event) {
  render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
  act(() => probe.modal.openEventEditor(ev));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
}

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

async function savedPerDay() {
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(updateEvent).toHaveBeenCalled());
  return vi.mocked(updateEvent).mock.calls[0]![1].per_day_times ?? '';
}

describe('per-day times in the event editor', () => {
  beforeEach(() => { vi.mocked(updateEvent).mockClear(); });

  it('shows a row per repeating day when a day has its own time', async () => {
    await open(series);
    expect(screen.getByRole('switch', { name: 'Same time every day' }).getAttribute('aria-checked')).toBe('false');
    expect(value('Monday start')).toBe('11:00');
    expect(value('Monday end')).toBe('12:15');
    expect(value('Wednesday start')).toBe('09:00');
    expect(value('Wednesday end')).toBe('09:30');
  });

  it('writes every selected day in the stored shape', async () => {
    await open(series);
    fireEvent.change(screen.getByLabelText('Wednesday start'), { target: { value: '14:00' } });
    fireEvent.change(screen.getByLabelText('Wednesday end'), { target: { value: '15:00' } });
    expect(JSON.parse(await savedPerDay())).toEqual({
      1: { start: '11:00', end: '12:15' },
      3: { start: '14:00', end: '15:00' },
    });
  });

  it('"Same time every day" clears the overrides', async () => {
    await open(series);
    fireEvent.click(screen.getByRole('switch', { name: 'Same time every day' }));
    expect(screen.queryByLabelText('Monday start')).toBeNull();
    expect(await savedPerDay()).toBe('');
  });

  it('turning it off seeds each day with the series time', async () => {
    await open({ ...series, per_day_times: '' });
    const same = screen.getByRole('switch', { name: 'Same time every day' });
    expect(same.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(same);
    expect(value('Monday start')).toBe('09:00');
    fireEvent.click(screen.getByRole('button', { name: 'Copy Monday to every day' }));
    fireEvent.change(screen.getByLabelText('Monday start'), { target: { value: '08:00' } });
    expect(JSON.parse(await savedPerDay())).toEqual({
      1: { start: '08:00', end: '09:30' },
      3: { start: '09:00', end: '09:30' },
    });
  });

  it('blocks the save while a day ends before it starts', async () => {
    await open(series);
    fireEvent.change(screen.getByLabelText('Wednesday end'), { target: { value: '08:00' } });
    expect(screen.getByText('Each day must end after it starts.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await new Promise(r => setTimeout(r, 20));
    expect(updateEvent).not.toHaveBeenCalled();
  });
});
