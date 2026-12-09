import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe } from './fixtures';
import type { Event } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
  checkConflicts: vi.fn(async () => ({ conflicts: [] })),
  createEvent: vi.fn(async (p: Partial<Event>) => ({ event: { ...p, id: 77 } as Event, conflicts: [] })),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import { createEvent } from '../../../api';

// Chrome 158 in en-US reports these values, one per key, while 12112026 is typed into a date
// field holding 2026-12-09 from its month part. The year part fills from the right.
const TYPED_12112026 = ['2026-01-09', '2026-12-09', '2026-12-01', '2026-12-11', '0002-12-11', '0020-12-11', '0202-12-11', '2026-12-11'];

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const report = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });

async function openNewEvent() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 9, 12, 50));
  render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
  act(() => probe.modal.openEventEditor(null));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
  fireEvent.change(screen.getByRole('textbox', { name: 'Event title' }), { target: { value: 'Dentist appointment' } });
}

async function create() {
  fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
  await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
  return vi.mocked(createEvent).mock.calls[0]![0];
}

describe('a date typed into the event editor key by key', () => {
  beforeEach(() => { vi.mocked(createEvent).mockClear(); });
  afterEach(() => { vi.useRealTimers(); });

  it('keeps the end an hour after the start, then saves the times typed after it', async () => {
    await openNewEvent();
    for (const v of TYPED_12112026) {
      report('Date', v);
      expect([value('Date'), value('End time')], `after the Date field reported ${v}`).toEqual([v, '14:00']);
    }

    report('Start time', '');
    report('Start time', '15:00');
    report('End time', '');
    report('End time', '16:00');
    expect([value('Start time'), value('End time')]).toEqual(['15:00', '16:00']);

    expect(await create()).toMatchObject({ start_time: '2026-12-11T15:00:00', end_time: '2026-12-11T16:00:00' });
  });

  it('does not store a year with more than four digits', async () => {
    await openNewEvent();
    for (const v of [...TYPED_12112026, '20261-12-11']) report('Date', v);
    expect([value('Date'), value('Start time'), value('End time')]).toEqual(['2026-12-11', '13:00', '14:00']);

    expect(await create()).toMatchObject({ start_time: '2026-12-11T13:00:00', end_time: '2026-12-11T14:00:00' });
  });

  it('keeps the End time while the End date is typed', async () => {
    await openNewEvent();
    fireEvent.click(screen.getByRole('button', { name: 'Ends another day' }));
    for (const v of TYPED_12112026) {
      report('End date', v);
      expect([value('End date'), value('End time')], `after the End date field reported ${v}`).toEqual([v, '14:00']);
    }

    expect(await create()).toMatchObject({ start_time: '2026-12-09T13:00:00', end_time: '2026-12-11T14:00:00' });
  });

  it('moves an all-day event to the typed date', async () => {
    await openNewEvent();
    fireEvent.click(screen.getByRole('switch', { name: 'All day' }));
    for (const v of TYPED_12112026) {
      report('Start date', v);
      expect(value('Start date'), `after the Start date field reported ${v}`).toBe(v);
    }
    expect(value('End date')).toBe('2026-12-11');

    expect(await create()).toMatchObject({ is_all_day: true, start_time: '2026-12-11T00:00:00', end_time: '2026-12-11T23:59:59' });
  });
});
