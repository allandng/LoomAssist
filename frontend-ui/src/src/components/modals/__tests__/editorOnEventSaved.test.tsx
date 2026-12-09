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
}));
import { createEvent, updateEvent } from '../../../api';

vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));

const createMock = vi.mocked(createEvent);
const updateMock = vi.mocked(updateEvent);

function renderRoot(reload = vi.fn()) {
  render(<Providers><ModalRoot onSaved={reload} /></Providers>);
  return reload;
}

async function timelinesLoaded() {
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
}

describe('event editor onEventSaved', () => {
  beforeEach(() => { createMock.mockReset(); updateMock.mockReset(); });

  it('hands the created event to the opener and still reloads the app', async () => {
    const created = makeEvent({ id: 42, title: 'Call Sam', start_time: '2026-12-10T09:00:00', end_time: '2026-12-10T10:00:00' });
    createMock.mockResolvedValue({ event: created, conflicts: [] });
    const onSaved = vi.fn();
    const reload = renderRoot();
    act(() => probe.modal.openEventEditor(null, '2026-12-10', undefined, undefined, undefined, { title: 'Call Sam', onSaved }));
    await timelinesLoaded();

    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(created));
    expect(reload).toHaveBeenCalled();
  });

  it('hands the updated event to the opener', async () => {
    const ev = makeEvent({ id: 7, title: 'Dentist' });
    const saved = { ...ev, title: 'Dentist visit' };
    updateMock.mockResolvedValue({ event: saved, conflicts: [] });
    const onSaved = vi.fn();
    renderRoot();
    act(() => probe.modal.openEventEditor(ev, undefined, undefined, undefined, undefined, { onSaved }));
    await timelinesLoaded();

    fireEvent.change(screen.getByRole('textbox', { name: 'Event title' }), { target: { value: 'Dentist visit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
  });

  it('does not call it when the save fails', async () => {
    createMock.mockRejectedValue(new Error('HTTP 500'));
    const onSaved = vi.fn();
    renderRoot();
    act(() => probe.modal.openEventEditor(null, '2026-12-10', undefined, undefined, undefined, { title: 'Call Sam', onSaved }));
    await timelinesLoaded();

    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));

    await waitFor(() => expect(createMock).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create event' })).toBeTruthy());
    expect(onSaved).not.toHaveBeenCalled();
  });
});
