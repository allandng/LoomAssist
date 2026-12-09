import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { StudyBlockModal } from '../StudyBlockModal';
import { AutopilotReviewModal } from '../AutopilotReviewModal';
import { Providers } from './harness';
import { probe, makeEvent } from './fixtures';
import type { AutopilotProposal } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
  checkConflicts: vi.fn(async () => ({ conflicts: [] })),
  createEvent: vi.fn(),
  deleteEvent: vi.fn(async () => {}),
  getStudyBlockPreview: vi.fn(),
  confirmStudyBlocks: vi.fn(),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import { createEvent, deleteEvent, getStudyBlockPreview, confirmStudyBlocks, listEvents } from '../../../api';

let nextId = 100;
beforeEach(() => {
  vi.clearAllMocks();
  nextId = 100;
  vi.mocked(createEvent).mockImplementation(async p => ({ event: { ...makeEvent(), ...p, id: nextId++ }, conflicts: [] }));
});

const deletedIds = () => vi.mocked(deleteEvent).mock.calls.map(c => c[0]);

describe('event editor undo and redo', () => {
  it('redo re-creates a created event and the next undo removes the new copy', async () => {
    render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
    act(() => probe.modal.openEventEditor(null, '2026-12-10', undefined, undefined, undefined, { title: 'Call Sam' }));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));

    await act(() => probe.undo.undo());
    expect(deletedIds()).toEqual([100]);
    await act(() => probe.undo.redo());
    expect(createEvent).toHaveBeenCalledTimes(2);
    await act(() => probe.undo.undo());
    expect(deletedIds()).toEqual([100, 101]);
  });

  it('redo after undoing a delete removes the restored event', async () => {
    render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
    act(() => probe.modal.openEventEditor(makeEvent({ id: 7 })));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deletedIds()).toEqual([7]));

    await act(() => probe.undo.undo());
    expect(createEvent).toHaveBeenCalledTimes(1);
    await act(() => probe.undo.redo());
    expect(deletedIds()).toEqual([7, 100]);
  });
});

describe('study block undo and redo', () => {
  const deadline = makeEvent({ id: 3, title: 'Midterm', start_time: '2026-12-20T09:00:00', end_time: '2026-12-20T11:00:00' });
  const blocks = [
    { title: 'Study: Midterm', start_time: '2026-12-15T18:00:00', end_time: '2026-12-15T19:30:00', description: '', calendar_id: 1 },
    { title: 'Study: Midterm', start_time: '2026-12-16T18:00:00', end_time: '2026-12-16T19:30:00', description: '', calendar_id: 1 },
  ];

  async function schedule() {
    vi.mocked(getStudyBlockPreview).mockResolvedValue(blocks);
    render(<Providers><StudyBlockModal deadlineEvent={deadline} subject="Midterm" onSaved={vi.fn()} /></Providers>);
    fireEvent.click(screen.getByRole('button', { name: 'Preview sessions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Schedule 2 sessions' }));
    await waitFor(() => expect(confirmStudyBlocks).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(probe.undo.canUndo).toBe(true));
  }

  it('undo deletes the blocks it created, and redo makes new ones', async () => {
    vi.mocked(confirmStudyBlocks)
      .mockResolvedValueOnce({ created_count: 2, events: [makeEvent({ id: 11 }), makeEvent({ id: 12 })] } as never)
      .mockResolvedValueOnce({ created_count: 2, events: [makeEvent({ id: 21 }), makeEvent({ id: 22 })] } as never);
    await schedule();

    await act(() => probe.undo.undo());
    expect(deletedIds()).toEqual([11, 12]);
    await act(() => probe.undo.redo());
    expect(confirmStudyBlocks).toHaveBeenCalledTimes(2);
    await act(() => probe.undo.undo());
    expect(deletedIds()).toEqual([11, 12, 21, 22]);
  });

  it('finds the new blocks by title and start when the response has no ids', async () => {
    vi.mocked(confirmStudyBlocks).mockResolvedValueOnce({ created_count: 2 });
    vi.mocked(listEvents).mockResolvedValue([
      makeEvent({ id: 31, ...blocks[0] }), makeEvent({ id: 32, ...blocks[1] }), makeEvent({ id: 33, title: 'Other' }),
    ]);
    await schedule();
    await act(() => probe.undo.undo());
    expect(deletedIds()).toEqual([31, 32]);
  });
});

describe('autopilot undo and redo', () => {
  const proposals: AutopilotProposal[] = [1, 2, 3].map(n => ({
    task_id: n, task_title: `Task ${n}`, start: `2026-12-1${n}T09:00:00`, end: `2026-12-1${n}T10:00:00`, rationale: 'Free morning',
  } as AutopilotProposal));

  it('a partial failure still gets an undo for what was created, and redo re-creates it', async () => {
    vi.mocked(createEvent)
      .mockImplementationOnce(async p => ({ event: { ...makeEvent(), ...p, id: 41 }, conflicts: [] }))
      .mockImplementationOnce(async p => ({ event: { ...makeEvent(), ...p, id: 42 }, conflicts: [] }))
      .mockRejectedValueOnce(new Error('HTTP 500'));
    render(<Providers><AutopilotReviewModal proposals={proposals} overflow={[]} timelines={[]} onApplied={vi.fn()} /></Providers>);
    fireEvent.click(screen.getByRole('button', { name: 'Add 3 to calendar' }));
    await waitFor(() => expect(probe.undo.canUndo).toBe(true));

    await act(() => probe.undo.undo());
    expect(deletedIds()).toEqual([41, 42]);
    await act(() => probe.undo.redo());
    const redone = vi.mocked(createEvent).mock.calls.slice(3).map(c => c[0].title);
    expect(redone).toEqual(['Task 1', 'Task 2']);
  });
});
