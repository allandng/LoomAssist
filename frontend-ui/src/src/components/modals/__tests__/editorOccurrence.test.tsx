import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe, makeEvent } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
  checkConflicts: vi.fn(async () => ({ conflicts: [] })),
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(async () => {}),
  skipEventDate: vi.fn(async () => ({})),
  unskipEventDate: vi.fn(async () => ({})),
  resolveConflict: vi.fn(async () => ({ suggestions: [] })),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import {
  createEvent, updateEvent, deleteEvent, skipEventDate, unskipEventDate, checkConflicts, resolveConflict,
} from '../../../api';

// A weekly Monday standup that started on Mon Apr 20; the user opened Mon Dec 7.
const series = makeEvent({
  id: 1, title: 'Standup', is_recurring: true, recurrence_days: '1',
  start_time: '2026-04-20T09:00:00', end_time: '2026-04-20T09:30:00',
});

async function openOccurrence(ev = series, onSaved = vi.fn()) {
  render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
  act(() => probe.modal.openEventEditor(ev, undefined, '2026-12-07', undefined, undefined, { onSaved }));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
  return onSaved;
}

describe('editing an occurrence of a repeating event', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('names the occurrence and says the edit applies to every event', async () => {
    await openOccurrence();
    expect(screen.getByRole('dialog', { name: 'Edit event' }).textContent).toMatch(/Mon, Dec 7/);
    expect(screen.getByText(/editing all events/i)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'All events' }).getAttribute('aria-checked')).toBe('true');
  });

  it('saves all events to the series row with the series date, never the occurrence date', async () => {
    vi.mocked(updateEvent).mockImplementation(async (_id, p) => ({ event: { ...series, ...p } as typeof series, conflicts: [] }));
    await openOccurrence();
    fireEvent.change(screen.getByRole('textbox', { name: 'Event title' }), { target: { value: 'Daily standup' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateEvent).toHaveBeenCalled());
    const [id, payload] = vi.mocked(updateEvent).mock.calls[0]!;
    expect(id).toBe(1);
    expect(payload.start_time).toBe('2026-04-20T09:00:00');
    expect(payload.title).toBe('Daily standup');
    expect(createEvent).not.toHaveBeenCalled();
  });

  it('"This event" shows the occurrence and saves it as a one-off copy, skipping the date in the series', async () => {
    const copy = makeEvent({ id: 9, title: 'Standup', start_time: '2026-12-07T10:00:00', end_time: '2026-12-07T10:30:00' });
    vi.mocked(createEvent).mockResolvedValue({ event: copy, conflicts: [] });
    const onSaved = await openOccurrence();

    fireEvent.click(screen.getByRole('radio', { name: 'This event' }));
    expect((screen.getByLabelText('Date') as HTMLInputElement).value).toBe('2026-12-07');
    expect((screen.getByLabelText('Start time') as HTMLInputElement).value).toBe('09:00');
    expect(screen.queryByRole('group', { name: 'Repeat on' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '10:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(skipEventDate).toHaveBeenCalledWith(1, { date: '2026-12-07' }));
    const payload = vi.mocked(createEvent).mock.calls[0]![0];
    expect(payload).toMatchObject({ start_time: '2026-12-07T10:00:00', end_time: '2026-12-07T10:30:00', is_recurring: false, recurrence_days: '' });
    expect(updateEvent).not.toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith(copy);

    await act(() => probe.undo.undo());
    expect(deleteEvent).toHaveBeenCalledWith(9);
    expect(unskipEventDate).toHaveBeenCalledWith(1, { date: '2026-12-07' });
  });

  it('a suggested time in "This event" goes to the copy, not the series', async () => {
    vi.mocked(checkConflicts).mockResolvedValueOnce({ conflicts: [{ id: 3, title: 'Review' }] } as Awaited<ReturnType<typeof checkConflicts>>);
    vi.mocked(resolveConflict).mockResolvedValueOnce({
      suggestions: [{ start: '2026-12-07T13:00:00', end: '2026-12-07T13:30:00', rationale: 'Free after lunch' }],
    } as Awaited<ReturnType<typeof resolveConflict>>);
    vi.mocked(createEvent).mockResolvedValue({ event: makeEvent({ id: 9 }), conflicts: [] });
    await openOccurrence();

    fireEvent.click(screen.getByRole('radio', { name: 'This event' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    fireEvent.click(await screen.findByRole('button', { name: /Free after lunch/ }));

    await waitFor(() => expect(skipEventDate).toHaveBeenCalledWith(1, { date: '2026-12-07' }));
    expect(vi.mocked(createEvent).mock.calls[0]![0]).toMatchObject({ start_time: '2026-12-07T13:00:00', is_recurring: false });
    expect(updateEvent).not.toHaveBeenCalled();
  });

  it('uses the per-day time of the occurrence weekday', async () => {
    await openOccurrence({ ...series, per_day_times: JSON.stringify({ 1: { start: '11:00', end: '12:15' } }) });
    fireEvent.click(screen.getByRole('radio', { name: 'This event' }));
    expect((screen.getByLabelText('Start time') as HTMLInputElement).value).toBe('11:00');
    expect((screen.getByLabelText('End time') as HTMLInputElement).value).toBe('12:15');
  });

  it('a series opened without an occurrence shows no scope choice', async () => {
    render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
    act(() => probe.modal.openEventEditor(series));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
    expect(screen.queryByRole('radio', { name: 'This event' })).toBeNull();
  });
});
