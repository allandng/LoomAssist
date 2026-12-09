import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe, makeEvent } from './fixtures';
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
  createEvent: vi.fn(async (p: Partial<Event>) => ({ event: { ...makeEvent(), ...p, id: 50 }, conflicts: [] })),
  updateEvent: vi.fn(async (id: number, p: Partial<Event>) => ({ event: { ...wireSprintPlanning, ...p, id }, conflicts: [] })),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import { createEvent, updateEvent } from '../../../api';

async function open(...args: Parameters<typeof probe.modal.openEventEditor>) {
  render(<StrictMode><Providers><ModalRoot onSaved={vi.fn()} /></Providers></StrictMode>);
  act(() => probe.modal.openEventEditor(...args));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
}

const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
/** The cleaned fields of what the service received. */
const sent = (fn: typeof createEvent | typeof updateEvent) => {
  const call = vi.mocked(fn).mock.calls[0]!;
  const p = call[call.length - 1] as Partial<Event>;
  return { location: p.location, travel: p.travel_time_minutes, prep: p.prep_minutes, checklist: JSON.parse(p.checklist!) };
};
const CLEAN = { location: 'Edge Room 5', travel: null, prep: null, checklist: [{ text: 'Bring slides', done: false }] };

/** What the edge run typed: padded location, negative minutes, a blank and a spaces-only checklist row. */
function fillUncleaned() {
  type(screen.getByRole('textbox', { name: 'Location' }), '  Edge Room 5  ');
  type(screen.getByRole('spinbutton', { name: 'Travel time in minutes' }), '-15');
  type(screen.getByLabelText('Event type'), 'lecture');
  type(screen.getByLabelText('Prep before'), '-10');
  const had = screen.queryAllByRole('textbox', { name: /^Checklist item/ }).length;
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
  type(screen.getByRole('textbox', { name: `Checklist item ${had + 1}` }), ' Bring slides ');
  type(screen.getByRole('textbox', { name: `Checklist item ${had + 3}` }), '   ');
}

describe('the editor sends clean values', () => {
  beforeEach(() => { vi.mocked(createEvent).mockClear(); vi.mocked(updateEvent).mockClear(); });

  it('a new event goes out with the location trimmed, no negative minutes and no blank checklist rows', async () => {
    await open(null, '2026-12-11');
    type(screen.getByRole('textbox', { name: 'Event title' }), 'Edge lecture');
    fillUncleaned();
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(sent(createEvent)).toEqual(CLEAN);
  });

  it('an edited event goes out clean the same way', async () => {
    await open(wireSprintPlanning as Event);
    fillUncleaned();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(updateEvent).toHaveBeenCalledTimes(1));
    // The row the event already had stays as it was.
    expect(sent(updateEvent)).toEqual({
      ...CLEAN, checklist: [expect.objectContaining({ text: 'Review backlog', done: true }), ...CLEAN.checklist],
    });
  });

  it('a negative travel time reads 0 once the user leaves the field', async () => {
    await open(null, '2026-12-11');
    const travel = screen.getByRole('spinbutton', { name: 'Travel time in minutes' }) as HTMLInputElement;
    type(travel, '-15');
    fireEvent.blur(travel);
    expect(travel.value).toBe('');
    type(travel, '20');
    fireEvent.blur(travel);
    expect(travel.value).toBe('20');
  });
});
