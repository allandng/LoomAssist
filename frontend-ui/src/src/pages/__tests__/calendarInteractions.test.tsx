// The calendar page with the real FullCalendar: events without a row, the
// keyboard move, the options FullCalendar is handed, and the mouse drag.
// Each describe below says what it pins.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { CalendarApi } from '@fullcalendar/core';
import type { Calendar, Event } from '../../types';

vi.mock('../../api', () => ({
  listEvents: vi.fn(), listCalendars: vi.fn(), listTemplates: vi.fn(async () => []),
  listTimeBlockTemplates: vi.fn(async () => []), analyzeSchedule: vi.fn(async () => ({ warnings: [] })),
  detectExamClusters: vi.fn(async () => ({ warnings: [] })), getProcrastinationRadar: vi.fn(async () => ({ warnings: [] })),
  getMissedEvents: vi.fn(async () => ({ items: [], truncated: false })),
  createEvent: vi.fn(async () => ({ event: { id: 99 }, conflicts: [] })), updateEvent: vi.fn(async () => ({})),
  deleteEvent: vi.fn(), clockEvent: vi.fn(),
  skipEventDate: vi.fn(async () => ({})), unskipEventDate: vi.fn(async () => ({})),
  createCalendar: vi.fn(), updateCalendar: vi.fn(), deleteCalendar: vi.fn(),
  createTemplate: vi.fn(), deleteTemplate: vi.fn(), findFreeSlots: vi.fn(),
  createTimeBlockTemplate: vi.fn(), deleteTimeBlockTemplate: vi.fn(), applyTimeBlockTemplate: vi.fn(),
  exportTimelinesICS: vi.fn(), createJournalText: vi.fn(),
}));
vi.mock('../../contexts/SyncContext', () => ({ useSync: () => ({ connections: [] }) }));
const notify = vi.hoisted(() => vi.fn());
vi.mock('../../store/notifications', () => ({
  useNotifications: () => ({ addNotification: notify }),
  buildMutationToast: vi.fn(),
}));
// The page keeps its calendar ref to itself; keep a handle on the API so a
// test can select a slot the way a click does, and record the props of every
// render so a test can call the page's callbacks the way FullCalendar does.
const fc = vi.hoisted(() => ({ api: null as CalendarApi | null, props: [] as Record<string, unknown>[] }));
vi.mock('@fullcalendar/react', async (importOriginal) => {
  const Real = (await importOriginal<typeof import('@fullcalendar/react')>()).default;
  class Kept extends Real {
    componentDidMount() { super.componentDidMount(); fc.api = this.getApi(); }
    render() { fc.props.push({ ...this.props }); return super.render(); }
  }
  return { default: Kept };
});

import * as api from '../../api';
import { buildMutationToast } from '../../store/notifications';
import { CalendarPage } from '../CalendarPage';
import { CalendarNavProvider, useCalendarNav } from '../../contexts/CalendarNavContext';
import { UndoProvider } from '../../contexts/UndoContext';
import { ModalProvider, useModal } from '../../contexts/ModalContext';
import { DialogHost } from '../../components/ui';
import { TopBar } from '../../components/shared/TopBar';
import { useShortcuts } from '../../hooks/useShortcuts';
import { wireSprintPlanning } from '../../components/calendar/__tests__/fixtures';

// jsdom has no layout. FullCalendar places time-grid background events and
// the select mirror only after it measures the slots, so give every element a size.
const sizes = { offsetHeight: 600, offsetWidth: 800, clientHeight: 600, clientWidth: 800 };
const saved = new Map<string, PropertyDescriptor | undefined>();
beforeAll(() => {
  for (const [k, v] of Object.entries(sizes)) {
    saved.set(k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k));
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
  }
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterAll(() => {
  for (const [k, d] of saved) if (d) Object.defineProperty(HTMLElement.prototype, k, d);
});

const pad = (n: number) => String(n).padStart(2, '0');
const today = new Date();
const day = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const at = (h: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, (h % 1) * 60);

const work: Calendar = { id: 1, name: 'Work', description: '', color: '#6366f1' } as Calendar;
const review: Event = {
  id: 7, title: 'Design review', start_time: `${day}T09:00:00`, end_time: `${day}T10:00:00`, calendar_id: 1,
  is_recurring: false, recurrence_days: '', recurrence_end: '', description: '', unique_description: '',
  reminder_minutes: 0, external_uid: '', timezone: 'local', is_all_day: false,
  skipped_dates: '', per_day_times: '', checklist: '',
};
const twoWeeksOut = new Date(today.getTime() + 14 * 86_400_000);
/** The same review, every day for two weeks. */
const daily: Event = {
  ...review, id: 8, is_recurring: true, recurrence_days: '0,1,2,3,4,5,6',
  recurrence_end: `${twoWeeksOut.getFullYear()}-${pad(twoWeeksOut.getMonth() + 1)}-${pad(twoWeeksOut.getDate())}`,
};

// What the page's surroundings see: the nav (its reload is what a save in the
// editor sheet calls) and the open modal.
const ctx = { nav: null as ReturnType<typeof useCalendarNav> | null, modal: null as ReturnType<typeof useModal>['modal'] | null };

function WeekView() {
  const nav = useCalendarNav();
  const { modal } = useModal();
  useEffect(() => { ctx.nav = nav; ctx.modal = modal; });
  const { setView } = nav;
  useEffect(() => { setView('Week'); }, [setView]);
  return null;
}

/** The top bar's view switcher, wired to the nav the way App.tsx wires it. */
function CalendarTopBar() {
  const nav = useCalendarNav();
  return <TopBar kind="calendar" view={nav.view} onView={nav.setView} dateLabel={nav.dateLabel} />;
}

async function openWeek(events: Event[], timelines: Calendar[] = [work], around?: ReactNode) {
  vi.mocked(api.listEvents).mockResolvedValue(events);
  vi.mocked(api.listCalendars).mockResolvedValue(timelines);
  render(
    <MemoryRouter>
      <UndoProvider><ModalProvider><CalendarNavProvider>
        <WeekView />
        {around}
        <CalendarPage />
        <DialogHost />
      </CalendarNavProvider></ModalProvider></UndoProvider>
    </MemoryRouter>,
  );
  if (events.length) await screen.findAllByRole('button', { name: /^Design review,/ });
  else await act(async () => {});
}

/** Presses a key on the focused element. False when a handler cancelled the keydown. */
function key(k: string, init: KeyboardEventInit = {}) {
  let notCancelled = true;
  act(() => {
    notCancelled = (document.activeElement ?? window).dispatchEvent(
      new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
  });
  return notCancelled;
}
const settle = () => act(async () => {});

/** What api.ts throws when the local service answers with an error status. */
const answered = (status: number) => Object.assign(new Error(`→ ${status}`), { name: 'ApiError', status });
/** What fetch throws when nothing answers on the port. */
const noAnswer = () => new TypeError('Failed to fetch');

function startKeyboardMove() {
  act(() => { window.dispatchEvent(new CustomEvent('loom-event-nav', { detail: { dir: 'next' } })); });
  key('ArrowDown', { ctrlKey: true });
  const phantom = document.querySelector<HTMLElement>('.fc-bg-event.loom-move-phantom');
  expect(phantom).not.toBeNull();
  return phantom!;
}

// Calls a callback the page handed FullCalendar, from its latest render, the
// way FullCalendar calls it. Returns what the callback returned.
type Handler = (...args: unknown[]) => unknown;
const latest = () => fc.props[fc.props.length - 1];
function call(name: string, ...args: unknown[]) {
  let result: unknown;
  act(() => { result = (latest()[name] as Handler)(...args); });
  return result;
}

// QuickPeek is the only element with "peek" in its class; a hover peek has no role.
const peekShown = () => document.querySelector('[class*="peek"]') !== null;
const calendarShown = () => screen.getAllByRole('button', { name: /^Design review,/ }).length > 0;

beforeEach(() => { document.body.innerHTML = ''; vi.clearAllMocks(); fc.props = []; });

// FullCalendar draws events that carry no LoomAssist row: the keyboard-move
// preview (a background event the page adds) and the select mirror (the
// placeholder a slot click or drag-to-create draws). They go through the same
// hooks as every event, so each hook must accept an event without a row.
describe('events without a row', () => {
  it('draws the keyboard-move preview as a plain block', async () => {
    await openWeek([review]);
    const phantom = startKeyboardMove();
    expect(phantom.textContent).toBe('');
    expect(calendarShown()).toBe(true);
  });

  it('opens no peek when the preview is clicked', async () => {
    await openWeek([review]);
    fireEvent.click(startKeyboardMove());
    expect(peekShown()).toBe(false);
    expect(calendarShown()).toBe(true);
  });

  it('opens no peek when the pointer rests on the preview', async () => {
    await openWeek([review]);
    const phantom = startKeyboardMove();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      fireEvent.mouseOver(phantom);
      act(() => { vi.advanceTimersByTime(400); });
      expect(peekShown()).toBe(false);
      expect(calendarShown()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws the select mirror as a plain block with its times under Quick create', async () => {
    await openWeek([review]);
    await act(async () => { fc.api!.select(at(20), at(20.5)); });

    expect(screen.getByRole('dialog', { name: 'Quick create event' })).toBeInTheDocument();
    // "8pm - 8:30pm", or "20:00 - 20:30" in a 24-hour locale.
    expect(document.querySelector('.fc-event-mirror')?.textContent).toMatch(/\b(8|20)\D.*\b(8|20):30/);
    expect(calendarShown()).toBe(true);
  });

  it('asks for a timeline first when a slot is selected with none', async () => {
    await openWeek([], []);
    await act(async () => { fc.api!.select(at(20), at(20.5)); });
    expect(screen.getByText('Create a timeline first')).toBeInTheDocument();
  });
});

// A finished keyboard move writes the way a drag does: Enter commits, a
// repeating event asks which dates, Escape cancels.
describe('keyboard move', () => {
  const writes = () => [api.updateEvent, api.createEvent, api.skipEventDate].flatMap(f => vi.mocked(f).mock.calls as unknown[]);

  it('writes a one-off event at its new time on Enter', async () => {
    await openWeek([review]);
    startKeyboardMove();
    key('Enter');
    await settle();
    expect(api.updateEvent).toHaveBeenCalledWith(7, expect.objectContaining({
      start_time: `${day}T09:15:00`, end_time: `${day}T10:15:00`,
    }));
    expect(document.querySelector('.loom-move-phantom')).toBeNull();
  });

  it('writes nothing after Escape', async () => {
    await openWeek([review]);
    startKeyboardMove();
    key('Escape');
    expect(document.querySelector('.loom-move-phantom')).toBeNull();
    key('Enter');
    await settle();
    expect(writes()).toEqual([]);
  });

  it('asks which dates of a repeating event to move, and Escape there writes nothing', async () => {
    await openWeek([daily]);
    startKeyboardMove();
    key('Enter');
    await settle();
    screen.getByRole('alertdialog', { name: 'Move "Design review"?' });
    expect(document.activeElement).toHaveTextContent('This event');
    key('Escape');
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(writes()).toEqual([]);
  });

  // A held Enter repeats its keydown. The repeats go to the dialog's focused
  // button, and a browser presses a button on an Enter keydown nobody cancelled.
  it('keeps a held Enter from answering the scope dialog', async () => {
    await openWeek([daily]);
    startKeyboardMove();
    key('Enter');
    await settle();
    const dialog = screen.getByRole('alertdialog', { name: 'Move "Design review"?' });

    expect(key('Enter', { repeat: true })).toBe(false);
    await settle();
    expect(dialog).toBeInTheDocument();
    expect(writes()).toEqual([]);
  });
});

// FullCalendar ends a mouse drag by comparing its context with the one it had
// at the last hover over a slot. Any option that changed in between gives it a
// new context, and it then treats the drop as a move to another calendar: it
// removes and re-adds the event and never fires eventDrop, so nothing saves.
// The page re-renders throughout a drag (the drag tint, the hover peek), so
// every prop it hands FullCalendar must keep its identity across those renders.
describe('FullCalendar options', () => {
  it('keep their identity through a hover, a drag, a resize and a date selection', async () => {
    await openWeek([review]);
    const event = fc.api!.getEventById('7')!;
    const el = screen.getAllByRole('button', { name: /^Design review,/ })[0];
    const view = fc.api!.view;
    const jsEvent = new MouseEvent('mousemove');
    const span = (h: number) => ({ start: at(h), end: at(h + 1), allDay: false });

    const before = latest();
    const rendersBefore = fc.props.length;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      call('eventMouseEnter', { el, event, jsEvent, view });
      act(() => { vi.advanceTimersByTime(400); }); // the hover peek opens
      call('eventDragStart', { el, event, jsEvent, view });
      call('eventMouseLeave', { el, event, jsEvent, view });
      call('eventAllow', span(11), event);
      call('eventAllow', span(12), event);
      call('eventDragStop', { el, event, jsEvent, view });
      call('eventResizeStart', { el, event, jsEvent, view });
      call('eventAllow', span(9), event);
      call('eventResizeStop', { el, event, jsEvent, view });
      call('selectAllow', span(14));
      call('selectAllow', span(15));
      act(() => { vi.advanceTimersByTime(1000); });
    } finally {
      vi.useRealTimers();
    }

    const after = fc.props.slice(rendersBefore);
    expect(after.length).toBeGreaterThan(0);
    const changed = Object.keys(before).filter(k => after.some(p => p[k] !== before[k]));
    expect(changed).toEqual([]);
  });
});

// A mouse drag ends in eventDrop (or eventResize), which jsdom cannot produce:
// FullCalendar finds the slot under the pointer from layout. These tests hand
// the page's callbacks what FullCalendar hands them after a real drag.
describe('mouse drag', () => {
  const writes = () => [api.updateEvent, api.createEvent, api.skipEventDate].flatMap(f => vi.mocked(f).mock.calls as unknown[]);

  /** What FullCalendar passes after the date `fcId` was dragged to start at `h` o'clock. */
  function dropped(fcId: string, h: number, { altKey = false } = {}) {
    const oldEvent = fc.api!.getEventById(fcId)!;
    const start = at(h);
    const end = new Date(start.getTime() + (oldEvent.end!.getTime() - oldEvent.start!.getTime()));
    const event = { id: fcId, start, end, allDay: false, extendedProps: oldEvent.extendedProps };
    return { event, oldEvent, revert: vi.fn(), jsEvent: new MouseEvent('mouseup', { altKey }), view: fc.api!.view };
  }

  /** What FullCalendar passes for a hover, a drag start or a drag stop on the date `fcId`. */
  function on(fcId: string) {
    const event = fc.api!.getEventById(fcId)!;
    const el = document.querySelector<HTMLElement>(`[data-fc-id="${fcId}"]`)!;
    return { el, event, jsEvent: new MouseEvent('mousemove'), view: fc.api!.view };
  }

  it('writes a one-off event once at its new time', async () => {
    await openWeek([review]);
    const arg = dropped('7', 11);
    call('eventDrop', arg);
    await settle();

    expect(writes()).toHaveLength(1);
    expect(api.updateEvent).toHaveBeenCalledWith(7, expect.objectContaining({
      start_time: `${day}T11:00:00`, end_time: `${day}T12:00:00`,
    }));
    expect(arg.revert).not.toHaveBeenCalled();
  });

  it('records the move as one undo step', async () => {
    await openWeek([review]);
    call('eventDrop', dropped('7', 11));
    await settle();

    key('z', { ctrlKey: true });
    await settle();
    expect(api.updateEvent).toHaveBeenLastCalledWith(7, expect.objectContaining({
      start_time: `${day}T09:00:00`, end_time: `${day}T10:00:00`,
    }));
  });

  it('asks which dates of a repeating event to move, and Cancel puts the date back', async () => {
    await openWeek([daily]);
    const arg = dropped(`8_${day}`, 11);
    call('eventDrop', arg);
    await settle();
    screen.getByRole('alertdialog', { name: 'Move "Design review"?' });

    // The click that ends the drag lands on the grid after the dialog opens.
    const grid = document.querySelector('.fc-timegrid-col-frame')!;
    fireEvent.mouseUp(grid);
    fireEvent.click(grid);
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await settle();
    expect(arg.revert).toHaveBeenCalledOnce();
    expect(writes()).toEqual([]);
  });

  it('moves only the dropped date of a repeating event on "This event"', async () => {
    await openWeek([daily]);
    call('eventDrop', dropped(`8_${day}`, 11));
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'This event' }));
    await settle();

    expect(api.createEvent).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Design review', start_time: `${day}T11:00:00`, is_recurring: false,
    }));
    expect(api.skipEventDate).toHaveBeenCalledWith(8, { date: day });
    expect(api.updateEvent).not.toHaveBeenCalled();
  });

  it('copies the date on an Alt-drag and leaves the original in place', async () => {
    await openWeek([review]);
    const arg = dropped('7', 11, { altKey: true });
    call('eventDrop', arg);
    await settle();

    expect(arg.revert).toHaveBeenCalledOnce();
    expect(api.createEvent).toHaveBeenCalledWith(expect.objectContaining({ title: 'Design review', start_time: `${day}T11:00:00` }));
    expect(api.updateEvent).not.toHaveBeenCalled();
  });

  it('writes a resize', async () => {
    await openWeek([review]);
    const oldEvent = fc.api!.getEventById('7')!;
    const event = { id: '7', start: at(9), end: at(11), allDay: false, extendedProps: oldEvent.extendedProps };
    call('eventResize', { event, oldEvent, revert: vi.fn(), jsEvent: new MouseEvent('mouseup'), view: fc.api!.view });
    await settle();

    expect(api.updateEvent).toHaveBeenCalledWith(7, expect.objectContaining({
      start_time: `${day}T09:00:00`, end_time: `${day}T11:00:00`,
    }));
  });

  // FullCalendar mounts a mirror of the dragged event, with the same id and
  // row, and unmounts it when the drag ends. The real pill must stay reachable.
  it('keeps the dragged event in keyboard navigation after its drag mirror goes', async () => {
    await openWeek([review]);
    const pill = document.querySelector<HTMLElement>('[data-fc-id="7"]')!;
    const mirror = { ...on('7'), el: document.createElement('div'), isMirror: true };
    call('eventDidMount', mirror);
    call('eventWillUnmount', mirror);

    act(() => { window.dispatchEvent(new CustomEvent('loom-event-nav', { detail: { dir: 'next' } })); });
    expect(document.activeElement).toBe(pill);
  });

  // A peek shows the times the page last loaded. Over a drag, or a dropped
  // date whose write is still on its way, it would show the old time.
  it('opens no hover peek from the start of a drag until its change is written', async () => {
    await openWeek([review]);
    let finishWrite!: () => void;
    vi.mocked(api.updateEvent).mockImplementationOnce(() => new Promise(resolve => { finishWrite = () => resolve({} as never); }));
    const rest = (fcId: string) => { call('eventMouseEnter', on(fcId)); act(() => { vi.advanceTimersByTime(400); }); };

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      rest('7');
      expect(peekShown()).toBe(true);

      call('eventDragStart', on('7'));
      expect(peekShown()).toBe(false);
      rest('7');
      expect(peekShown()).toBe(false);

      call('eventDragStop', on('7'));
      call('eventDrop', dropped('7', 11));
      await settle(); // the write is on its way
      expect(api.updateEvent).toHaveBeenCalledOnce();
      rest('7');
      expect(peekShown()).toBe(false);

      await act(async () => { finishWrite(); });
      await settle();
      rest('7');
      expect(peekShown()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

// A mutation toast's Undo is the undo stack's undo, handed to the toast right
// after the handler pushed its entry. It must undo what the toast names.
describe('the Undo on a mutation toast', () => {
  it('after a peek delete, brings the event back and leaves the earlier move alone', async () => {
    await openWeek([review]);
    // An earlier change on the stack: the event was dragged to 11:00.
    const moved = fc.api!.getEventById('7')!;
    const event = { id: '7', start: at(11), end: at(12), allDay: false, extendedProps: moved.extendedProps };
    call('eventDrop', { event, oldEvent: moved, revert: vi.fn(), jsEvent: new MouseEvent('mouseup'), view: fc.api!.view });
    await settle();
    expect(api.updateEvent).toHaveBeenCalledOnce();

    const el = document.querySelector<HTMLElement>('[data-fc-id="7"]')!;
    call('eventClick', { el, event: fc.api!.getEventById('7')!, jsEvent: new MouseEvent('click'), view: fc.api!.view });
    fireEvent.click(screen.getByRole('button', { name: 'Delete event' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await settle();
    expect(api.deleteEvent).toHaveBeenCalledWith(7);

    const toast = vi.mocked(buildMutationToast).mock.calls.at(-1)![0];
    expect(toast).toMatchObject({ verb: 'Deleted', object: 'Design review' });
    await act(async () => { await toast.undo(); });

    expect(api.createEvent).toHaveBeenCalledWith(expect.objectContaining({ title: 'Design review', start_time: `${day}T09:00:00` }));
    expect(api.updateEvent).toHaveBeenCalledOnce();
  });
});

// FullCalendar keeps an event's element when the event moves in place or the
// page reloads (it reuses the element for the same id), and calls eventDidMount
// once per element. What the element is called, and what a keyboard move or
// edit starts from, must follow the event, not the moment it mounted.
describe('an event that changes while its element stays', () => {
  const home: Calendar = { id: 2, name: 'Home', description: '', color: '#10b981' } as Calendar;
  const clock = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const pill = () => document.querySelector<HTMLElement>('[data-fc-id="7"]')!;
  const focusNext = () => act(() => { window.dispatchEvent(new CustomEvent('loom-event-nav', { detail: { dir: 'next' } })); });

  async function reloadWith(events: Event[], timelines: Calendar[]) {
    vi.mocked(api.listEvents).mockResolvedValue(events);
    vi.mocked(api.listCalendars).mockResolvedValue(timelines);
    await act(async () => { ctx.nav!.reload(); });
    await settle();
  }

  it('after a drag, reads the new time and a keyboard move starts from it', async () => {
    await openWeek([review]);
    const el = pill();
    // FullCalendar moves the event in place, then reports the drop; the page writes and reloads.
    const event = fc.api!.getEventById('7')!;
    const oldEvent = { start: event.start, end: event.end, allDay: event.allDay, extendedProps: event.extendedProps };
    act(() => { event.setDates(at(11), at(12)); });
    vi.mocked(api.listEvents).mockResolvedValue([{ ...review, start_time: `${day}T11:00:00`, end_time: `${day}T12:00:00` }]);
    call('eventDrop', { event, oldEvent, revert: vi.fn(), jsEvent: new MouseEvent('mouseup'), view: fc.api!.view });
    await settle();

    expect(pill()).toBe(el);
    expect(el).toHaveAccessibleName(`Design review, ${clock(at(11))} to ${clock(at(12))}, Work`);

    focusNext();
    key('ArrowDown', { ctrlKey: true });
    key('Enter');
    await settle();
    expect(api.updateEvent).toHaveBeenLastCalledWith(7, expect.objectContaining({
      start_time: `${day}T11:15:00`, end_time: `${day}T12:15:00`,
    }));
  });

  it('after an edit saved in the editor, reads the new title, time and timeline and edits the new row', async () => {
    await openWeek([review], [work, home]);
    const el = pill();
    const edited = { ...review, title: 'Design review edited', start_time: `${day}T13:00:00`, end_time: `${day}T14:00:00`, calendar_id: 2 };
    await reloadWith([edited], [work, home]);

    expect(pill()).toBe(el);
    expect(el).toHaveAccessibleName(`Design review edited, ${clock(at(13))} to ${clock(at(14))}, Home`);

    focusNext();
    act(() => { window.dispatchEvent(new CustomEvent('loom-event-edit')); });
    expect(ctx.modal).toMatchObject({ name: 'event-editor', props: { event: edited } });
  });

  it('after its timeline is renamed, reads the new name', async () => {
    await openWeek([review]);
    const el = pill();
    await reloadWith([review], [{ ...work, name: 'Office' }]);

    expect(pill()).toBe(el);
    expect(el).toHaveAccessibleName(`Design review, ${clock(at(9))} to ${clock(at(10))}, Office`);
  });
});

// The page loads four lists: events, timelines, event templates and time-block
// templates. Each request can fail on its own, and the page says which failed
// and whether LoomAssist's local service answered.
describe('a list that does not load', () => {
  beforeEach(() => { localStorage.setItem('loom:panel:calendar', 'open'); });
  afterEach(() => { localStorage.removeItem('loom:panel:calendar'); });

  it('leaves the events and timelines on screen when the templates fail, and the panel says so', async () => {
    vi.mocked(api.listTemplates).mockRejectedValueOnce(answered(500));
    await openWeek([review]);

    expect(screen.getByRole('checkbox', { name: 'Show Work' })).toBeInTheDocument();
    expect(screen.getByText(/^Templates did not load\. .*returned an error \(500\)/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('says the events did not load and that the service answered', async () => {
    vi.mocked(api.listEvents).mockRejectedValueOnce(answered(500));
    await openWeek([]);
    await settle();

    expect(screen.getByText(/^Events did not load\. .*returned an error \(500\)/)).toBeInTheDocument();
    expect(screen.queryByText(/can't reach/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('says the service did not respond when nothing answers', async () => {
    vi.mocked(api.listEvents).mockRejectedValueOnce(noAnswer());
    await openWeek([]);
    await settle();

    expect(screen.getByText(/^Events did not load\. .*did not respond/)).toBeInTheDocument();
  });

  it('keeps the timelines in the panel when only the events fail', async () => {
    vi.mocked(api.listEvents).mockRejectedValueOnce(answered(500));
    await openWeek([]);
    await settle();

    expect(screen.getByRole('checkbox', { name: 'Show Work' })).toBeInTheDocument();
    expect(screen.queryByText('No timelines yet.')).toBeNull();
  });

  it('shows the events and says the timelines did not load instead of claiming there are none', async () => {
    vi.mocked(api.listCalendars).mockRejectedValueOnce(answered(500));
    await openWeek([review]);

    expect(screen.getByText(/^Timelines did not load\. .*returned an error \(500\)/)).toBeInTheDocument();
    expect(screen.queryByText('No timelines yet.')).toBeNull();
  });
});

describe('a quick create that does not save', () => {
  it('says the event was not saved and whether the service answered', async () => {
    vi.mocked(api.createEvent).mockRejectedValueOnce(answered(500));
    await openWeek([review]);
    await act(async () => { fc.api!.select(at(20), at(20.5)); });
    const title = screen.getByRole('textbox', { name: 'Event title' });
    fireEvent.change(title, { target: { value: 'Edge fails' } });
    fireEvent.keyDown(title, { key: 'Enter' });
    await settle();

    expect(notify).toHaveBeenCalledWith(expect.objectContaining({
      type: 'error',
      title: 'Could not create event',
      message: expect.stringMatching(/^"Edge fails" was not saved\. .*returned an error \(500\)/),
    }));
  });
});

describe('the Has checklist filter', () => {
  it('shows the events its count counts, and an empty checklist is not one', async () => {
    const planning = { ...wireSprintPlanning, start_time: `${day}T10:00:00`, end_time: `${day}T12:00:00` };
    // What the editor saves for an event whose checklist was never filled in.
    const empty = { ...planning, id: 3, title: 'Retro', start_time: `${day}T13:00:00`, end_time: `${day}T14:00:00`, checklist: '[]' };
    localStorage.setItem('loom:panel:calendar', 'open');
    try {
      await openWeek([review, planning, empty]);
      const filter = screen.getByRole('button', { name: /^Has checklist/ });
      fireEvent.click(filter);
      await settle();

      const shown = [...document.querySelectorAll('[data-fc-id]')].map(el => el.getAttribute('aria-label')!.split(',')[0]);
      expect(shown).toEqual(['Sprint Planning']);
      expect(filter).toHaveTextContent(/1$/);
    } finally {
      localStorage.removeItem('loom:panel:calendar');
    }
  });
});

// The calendar's Month, Delete and snooze keys, bound the way App.tsx binds them.
function CalendarKeys() {
  useShortcuts(useMemo(() => [
    { key: '1', handler: () => ctx.nav!.setView('Month') },
    { key: 'Delete', handler: () => window.dispatchEvent(new CustomEvent('loom-delete-selected')) },
    { key: 'ArrowRight', handler: () => window.dispatchEvent(new CustomEvent('loom-snooze-selected', { detail: { days: 1 } })) },
  ], []));
  return null;
}

describe('a shortcut pressed while a panel checkbox has focus', () => {
  beforeEach(() => { localStorage.setItem('loom:panel:calendar', 'open'); });
  afterEach(() => { localStorage.removeItem('loom:panel:calendar'); });

  it('switches to Month after a timeline is unticked', async () => {
    await openWeek([review]);
    render(<CalendarKeys />);
    const box = screen.getByRole('checkbox', { name: 'Show Work' });
    act(() => { box.focus(); });
    fireEvent.click(box);
    await settle();
    expect(box).not.toBeChecked();
    expect(box).toHaveFocus();

    key('1');
    await settle();

    expect(document.querySelector('.fc-dayGridMonth-view')).not.toBeNull();
  });
});

describe('a shortcut pressed while a question is open', () => {
  it('snoozes nothing behind the delete question', async () => {
    await openWeek([daily]);
    render(<CalendarKeys />);
    const event = fc.api!.getEventById(`8_${day}`)!;
    const el = document.querySelector<HTMLElement>(`[data-fc-id="8_${day}"]`)!;
    call('eventClick', { el, event, jsEvent: new MouseEvent('click'), view: fc.api!.view });

    key('Delete');
    await settle();
    screen.getByRole('alertdialog', { name: /^Delete/ });
    key('ArrowRight');
    await settle();

    expect(api.createEvent).not.toHaveBeenCalled();
    expect(api.skipEventDate).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog', { name: /^Delete/ })).toBeInTheDocument();
  });
});

describe('an arrow pressed on the focused view switcher', () => {
  function focusWeekSwitch() {
    const week = screen.getByRole('radio', { name: 'Week' });
    act(() => { week.focus(); });
    fireEvent.click(week);
  }

  it('moves Week to Day and does not snooze the selected date', async () => {
    await openWeek([daily], [work], <CalendarTopBar />);
    render(<CalendarKeys />);
    const event = fc.api!.getEventById(`8_${day}`)!;
    const el = document.querySelector<HTMLElement>(`[data-fc-id="8_${day}"]`)!;
    call('eventClick', { el, event, jsEvent: new MouseEvent('click'), view: fc.api!.view });
    focusWeekSwitch();

    key('ArrowRight');
    await settle();

    expect(document.querySelector('.fc-timeGridDay-view')).not.toBeNull();
    expect(api.createEvent).not.toHaveBeenCalled();
    expect(api.skipEventDate).not.toHaveBeenCalled();
  });

  it('does not also start a keyboard move of the event J landed on', async () => {
    await openWeek([review], [work], <CalendarTopBar />);
    act(() => { window.dispatchEvent(new CustomEvent('loom-event-nav', { detail: { dir: 'next' } })); });
    focusWeekSwitch();

    key('ArrowRight', { ctrlKey: true });
    await settle();

    expect(document.querySelector('.fc-timeGridDay-view')).not.toBeNull();
    expect(document.querySelector('.loom-move-phantom')).toBeNull();
  });
});
