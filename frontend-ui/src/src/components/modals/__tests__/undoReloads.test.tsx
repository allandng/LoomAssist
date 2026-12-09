import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { StudyBlockModal } from '../StudyBlockModal';
import { AutopilotReviewModal } from '../AutopilotReviewModal';
import { Providers } from './harness';
import { probe } from './fixtures';
import { wireStandup, wireSprintPlanning } from '../../calendar/__tests__/fixtures';
import type { AutopilotProposal, Event } from '../../../types';

/** Every write the service receives and every app reload, in the order they happen. */
const log: string[] = [];
const logged = <A extends unknown[], R>(name: string, impl: (...a: A) => R) => (...a: A) => { log.push(name); return impl(...a); };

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
  deleteEvent: vi.fn(),
  skipEventDate: vi.fn(),
  unskipEventDate: vi.fn(),
  createCalendar: vi.fn(),
  deleteCalendar: vi.fn(),
  getStudyBlockPreview: vi.fn(),
  confirmStudyBlocks: vi.fn(),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));
import * as api from '../../../api';

let nextId = 100;
beforeEach(() => {
  vi.clearAllMocks();
  nextId = 100;
  log.length = 0;
  vi.mocked(api.createEvent).mockImplementation(logged('createEvent', async (p: Parameters<typeof api.createEvent>[0]) => (
    { event: { ...wireSprintPlanning, ...p, id: nextId++ } as Event, conflicts: [] })));
  vi.mocked(api.updateEvent).mockImplementation(logged('updateEvent', async (id: number, p: Parameters<typeof api.updateEvent>[1]) => (
    { event: { ...wireSprintPlanning, ...p, id } as Event, conflicts: [], dependents: [] })));
  vi.mocked(api.deleteEvent).mockImplementation(logged('deleteEvent', async () => {}));
  vi.mocked(api.skipEventDate).mockImplementation(logged('skipEventDate', async () => ({}) as Awaited<ReturnType<typeof api.skipEventDate>>));
  vi.mocked(api.unskipEventDate).mockImplementation(logged('unskipEventDate', async () => ({}) as Awaited<ReturnType<typeof api.unskipEventDate>>));
  vi.mocked(api.createCalendar).mockImplementation(logged('createCalendar', async (p: Parameters<typeof api.createCalendar>[0]) => (
    { id: nextId++, ...p }) as Awaited<ReturnType<typeof api.createCalendar>>));
  vi.mocked(api.deleteCalendar).mockImplementation(logged('deleteCalendar', async () => {}) as typeof api.deleteCalendar);
});
afterEach(() => { vi.useRealTimers(); });

const reload = vi.fn(() => { log.push('reload'); });

async function openEditor(...args: Parameters<typeof probe.modal.openEventEditor>) {
  render(<StrictMode><Providers><ModalRoot onSaved={reload} /></Providers></StrictMode>);
  act(() => probe.modal.openEventEditor(...args));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
}

/** The step was done once; undo and redo must each write and then reload. */
async function expectUndoRedoReload(undoWrites: string[], redoWrites: string[]) {
  await waitFor(() => expect(probe.undo.canUndo).toBe(true));
  log.length = 0;
  await act(() => probe.undo.undo());
  expect(log).toEqual([...undoWrites, 'reload']);
  log.length = 0;
  await act(() => probe.undo.redo());
  expect(log).toEqual([...redoWrites, 'reload']);
}

const rename = (title: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Event title' }), { target: { value: title } });

describe('undo and redo of an event editor step reload the calendar after the write', () => {
  it('create', async () => {
    await openEditor(null, '2026-12-11');
    rename('Book club');
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
    await expectUndoRedoReload(['deleteEvent'], ['createEvent']);
  });

  it('edit', async () => {
    await openEditor(wireSprintPlanning as Event);
    rename('Sprint review');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await expectUndoRedoReload(['updateEvent'], ['updateEvent']);
  });

  it('edit one date of a series', async () => {
    await openEditor(wireStandup as Event, undefined, '2026-12-09');
    fireEvent.click(screen.getByRole('radio', { name: 'This event' }));
    rename('Standup with design');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await expectUndoRedoReload(['deleteEvent', 'unskipEventDate'], ['createEvent', 'skipEventDate']);
  });

  it('delete', async () => {
    await openEditor(wireSprintPlanning as Event);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await expectUndoRedoReload(['createEvent'], ['deleteEvent']);
  });

  it('delete one date of a series', async () => {
    await openEditor(wireStandup as Event, undefined, '2026-12-09');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'This occurrence' }));
    await expectUndoRedoReload(['unskipEventDate'], ['skipEventDate']);
  });

  it('mark as missed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 12, 0));
    await openEditor(wireSprintPlanning as Event);
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mark as missed' }));
    await expectUndoRedoReload(['updateEvent'], ['updateEvent']);
  });
});

describe('undo and redo of the other modals reload after the write', () => {
  it('create a timeline', async () => {
    render(<StrictMode><Providers><ModalRoot onSaved={reload} /></Providers></StrictMode>);
    act(() => probe.modal.openTimelineEditor());
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Physics' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create timeline' }));
    await expectUndoRedoReload(['deleteCalendar'], ['createCalendar']);
  });

  it('schedule study blocks', async () => {
    const block = { title: 'Study: Midterm', start_time: '2026-12-15T18:00:00', end_time: '2026-12-15T19:30:00', description: '', calendar_id: 1 };
    vi.mocked(api.getStudyBlockPreview).mockResolvedValue([block]);
    vi.mocked(api.confirmStudyBlocks).mockImplementation(logged('confirmStudyBlocks', async () => (
      { created_count: 1, events: [{ ...wireSprintPlanning, id: nextId++ } as Event] })));
    render(<StrictMode><Providers><StudyBlockModal deadlineEvent={wireSprintPlanning as Event} subject="Midterm" onSaved={reload} /></Providers></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Preview sessions' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Schedule 1 session' }));
    await expectUndoRedoReload(['deleteEvent'], ['confirmStudyBlocks']);
  });

  it('apply autopilot blocks', async () => {
    const proposals = [{ task_id: 1, task_title: 'Essay', start: '2026-12-14T09:00:00', end: '2026-12-14T10:00:00', rationale: 'Free morning' } as AutopilotProposal];
    render(<StrictMode><Providers><AutopilotReviewModal proposals={proposals} overflow={[]} timelines={[]} onApplied={reload} /></Providers></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 to calendar' }));
    await expectUndoRedoReload(['deleteEvent'], ['createEvent']);
  });
});
