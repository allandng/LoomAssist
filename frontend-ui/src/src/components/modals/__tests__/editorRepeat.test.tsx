import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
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
  createEvent: vi.fn(async (p: object) => ({ event: { ...makeEvent(), ...p, id: 50 }, conflicts: [] })),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import { createEvent } from '../../../api';

/** A new event on Friday 11 Dec 2026 at 18:00, as the edge run made it. */
async function openNewFriday() {
  render(<StrictMode><Providers><ModalRoot onSaved={vi.fn()} /></Providers></StrictMode>);
  act(() => probe.modal.openEventEditor(null, '2026-12-11'));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
  fireEvent.change(screen.getByRole('textbox', { name: 'Event title' }), { target: { value: 'Book club' } });
  fireEvent.change(screen.getByLabelText('Start time'), { target: { value: '18:00' } });
}

const repeatOn = () => fireEvent.click(screen.getByRole('switch', { name: 'Does not repeat' }));
const days = () => within(screen.getByRole('group', { name: 'Repeat on' })).getAllByRole('button');
const pressed = () => days().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.getAttribute('aria-label'));

/** Both ways a user saves: the primary button and Ctrl+Enter. */
async function trySave(button: string) {
  fireEvent.click(screen.getByRole('button', { name: button }));
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Event title' }), { key: 'Enter', ctrlKey: true });
  await new Promise(r => setTimeout(r, 30));
}

describe('a weekly repeat always has a day to show on', () => {
  beforeEach(() => { vi.mocked(createEvent).mockClear(); });

  it('turning repeat on ticks the weekday the event starts on, and the save repeats on it', async () => {
    await openNewFriday();
    repeatOn();
    expect(pressed()).toEqual(['Friday']);

    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createEvent).mock.calls[0]![0]).toMatchObject({ is_recurring: true, recurrence_days: '5' });
  });

  it('with every day unticked the save is refused, the days say why, and the draft stays', async () => {
    await openNewFriday();
    repeatOn();
    days().filter(b => b.getAttribute('aria-pressed') === 'true').forEach(b => fireEvent.click(b));

    await trySave('Create event');
    expect(createEvent).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Repeat on', description: 'Pick at least one day.' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'New event' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Event title' }) as HTMLInputElement).value).toBe('Book club');
  });
});

describe('a weekly repeat cannot end before its first date', () => {
  beforeEach(() => { vi.mocked(createEvent).mockClear(); });

  const setEnds = (day: string) => fireEvent.change(screen.getByLabelText('Ends'), { target: { value: day } });

  function expectRefusedAtEnds() {
    expect(createEvent).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Ends')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Ends before the first repeat.')).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('dialog', { name: 'New event' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Event title' }) as HTMLInputElement).value).toBe('Book club');
  }

  it('an end date before the start is refused at the Ends field and the draft stays', async () => {
    await openNewFriday();
    repeatOn();
    setEnds('2026-12-04');
    await trySave('Create event');
    expectRefusedAtEnds();
  });

  it('an end date before the first ticked weekday is refused the same way', async () => {
    await openNewFriday();
    repeatOn();
    fireEvent.click(screen.getByRole('button', { name: 'Friday' }));
    fireEvent.click(screen.getByRole('button', { name: 'Monday' }));
    setEnds('2026-12-13');
    await trySave('Create event');
    expectRefusedAtEnds();
  });

  it('an end on the first repeat date saves', async () => {
    await openNewFriday();
    repeatOn();
    setEnds('2026-12-11');
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(vi.mocked(createEvent).mock.calls[0]![0]).toMatchObject({ recurrence_days: '5', recurrence_end: '2026-12-11' });
  });
});
