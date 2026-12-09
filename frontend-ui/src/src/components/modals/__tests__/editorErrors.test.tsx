import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe, makeEvent, titles } from './fixtures';
import type { Event } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
  deleteEvent: vi.fn(async () => { throw new Error('HTTP 500'); }),
  skipEventDate: vi.fn(async () => { throw new Error('HTTP 500'); }),
  updateEvent: vi.fn(async () => { throw new Error('HTTP 500'); }),
  createTask: vi.fn(async () => { throw new Error('HTTP 500'); }),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));

// Ended in the past, so "Mark as missed" is offered.
const past = makeEvent({ id: 4, title: 'Gym', start_time: '2026-01-05T07:00:00', end_time: '2026-01-05T08:00:00' });

async function open(ev: Event, instanceDate?: string) {
  render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
  act(() => probe.modal.openEventEditor(ev, undefined, instanceDate));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
}

async function moreAction(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
  fireEvent.click(await screen.findByRole('menuitem', { name }));
}

const editorStillOpen = () => expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeTruthy();

describe('event editor failures are reported', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('delete', async () => {
    await open(past);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const confirmBox = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirmBox).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(titles()).toContain('Could not delete the event'));
    editorStillOpen();
  });

  it('delete one date of a series', async () => {
    await open(makeEvent({ id: 5, is_recurring: true, recurrence_days: '1' }), '2026-12-07');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'This occurrence' }));
    await waitFor(() => expect(titles()).toContain('Could not delete this date'));
    editorStillOpen();
  });

  it('mark as missed', async () => {
    await open(past);
    await moreAction('Mark as missed');
    await waitFor(() => expect(titles()).toContain('Could not mark the event as missed'));
    editorStillOpen();
  });

  it('add to task board', async () => {
    await open(past);
    await moreAction('Add to task board');
    await waitFor(() => expect(titles()).toContain('Could not add to the task board'));
  });
});
