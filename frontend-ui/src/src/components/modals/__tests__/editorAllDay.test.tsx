import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe } from './fixtures';
import { wireSprintPlanning } from '../../calendar/__tests__/fixtures';
import type { Event } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
  checkConflicts: vi.fn(async () => ({ conflicts: [] })),
  updateEvent: vi.fn(async (_id: number, p: Partial<Event>) => ({ event: { ...wireSprintPlanning, ...p }, conflicts: [] })),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import { updateEvent } from '../../../api';

async function open(...args: Parameters<typeof probe.modal.openEventEditor>) {
  render(<StrictMode><Providers><ModalRoot onSaved={vi.fn()} /></Providers></StrictMode>);
  act(() => probe.modal.openEventEditor(...args));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
}

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const toggleAllDay = () => fireEvent.click(screen.getByRole('switch', { name: 'All day' }));

describe('All day on and then off', () => {
  beforeEach(() => { vi.mocked(updateEvent).mockClear(); });

  it('brings back the times the user set', async () => {
    await open(null, '2026-12-11');
    fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '14:00' } });
    fireEvent.change(screen.getByLabelText('End time'), { target: { value: '16:30' } });

    toggleAllDay();
    expect(value('Start date')).toBe('2026-12-11');
    toggleAllDay();
    expect(value('Start time')).toBe('14:00');
    expect(value('End time')).toBe('16:30');
  });

  it('keeps the times a saved event had, and saves them', async () => {
    await open(wireSprintPlanning as Event);
    toggleAllDay();
    toggleAllDay();
    expect(value('Start time')).toBe('10:00');
    expect(value('End time')).toBe('12:00');

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
    expect(vi.mocked(updateEvent).mock.calls[0]![1]).toMatchObject({
      is_all_day: false, start_time: '2026-12-07T10:00:00', end_time: '2026-12-07T12:00:00',
    });
  });
});
