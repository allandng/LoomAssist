// FullCalendar draws events that carry no LoomAssist row: the keyboard-move
// preview (a background event the page adds) and the select mirror (the
// placeholder a slot click or drag-to-create draws). They go through the same
// hooks as every event, so each hook must accept an event without a row.
// A finished keyboard move writes the way a drag does: Enter commits, a
// repeating event asks which dates, Escape cancels.
// These tests drive the real page and the real FullCalendar.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useEffect } from 'react';
import type { CalendarApi } from '@fullcalendar/core';
import type { Calendar, Event } from '../../types';

vi.mock('../../api', () => ({
  listEvents: vi.fn(), listCalendars: vi.fn(), listTemplates: vi.fn(async () => []),
  listTimeBlockTemplates: vi.fn(async () => []), analyzeSchedule: vi.fn(async () => ({ warnings: [] })),
  detectExamClusters: vi.fn(async () => ({ warnings: [] })), getProcrastinationRadar: vi.fn(async () => ({ warnings: [] })),
  getMissedEvents: vi.fn(async () => ({ items: [], truncated: false })),
  createEvent: vi.fn(), updateEvent: vi.fn(async () => ({})), deleteEvent: vi.fn(), clockEvent: vi.fn(),
  skipEventDate: vi.fn(), unskipEventDate: vi.fn(),
  createCalendar: vi.fn(), updateCalendar: vi.fn(), deleteCalendar: vi.fn(),
  createTemplate: vi.fn(), deleteTemplate: vi.fn(), findFreeSlots: vi.fn(),
  createTimeBlockTemplate: vi.fn(), deleteTimeBlockTemplate: vi.fn(), applyTimeBlockTemplate: vi.fn(),
  exportTimelinesICS: vi.fn(), createJournalText: vi.fn(),
}));
vi.mock('../../contexts/SyncContext', () => ({ useSync: () => ({ connections: [] }) }));
vi.mock('../../store/notifications', () => ({
  useNotifications: () => ({ addNotification: vi.fn() }),
  buildMutationToast: vi.fn(),
}));
// The page keeps its calendar ref to itself; keep a handle on the API so a
// test can select a slot the way a click does.
const fc = vi.hoisted(() => ({ api: null as CalendarApi | null }));
vi.mock('@fullcalendar/react', async (importOriginal) => {
  const Real = (await importOriginal<typeof import('@fullcalendar/react')>()).default;
  class Kept extends Real {
    componentDidMount() { super.componentDidMount(); fc.api = this.getApi(); }
  }
  return { default: Kept };
});

import * as api from '../../api';
import { CalendarPage } from '../CalendarPage';
import { CalendarNavProvider, useCalendarNav } from '../../contexts/CalendarNavContext';
import { UndoProvider } from '../../contexts/UndoContext';
import { ModalProvider } from '../../contexts/ModalContext';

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

function WeekView() {
  const { setView } = useCalendarNav();
  useEffect(() => { setView('Week'); }, [setView]);
  return null;
}

async function openWeek(events: Event[], timelines: Calendar[] = [work]) {
  vi.mocked(api.listEvents).mockResolvedValue(events);
  vi.mocked(api.listCalendars).mockResolvedValue(timelines);
  render(
    <MemoryRouter>
      <UndoProvider><ModalProvider><CalendarNavProvider>
        <WeekView />
        <CalendarPage />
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

function startKeyboardMove() {
  act(() => { window.dispatchEvent(new CustomEvent('loom-event-nav', { detail: { dir: 'next' } })); });
  key('ArrowDown', { ctrlKey: true });
  const phantom = document.querySelector<HTMLElement>('.fc-bg-event.loom-move-phantom');
  expect(phantom).not.toBeNull();
  return phantom!;
}

const calendarShown = () => screen.getAllByRole('button', { name: /^Design review,/ }).length > 0;

beforeEach(() => { document.body.innerHTML = ''; vi.clearAllMocks(); });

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
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calendarShown()).toBe(true);
  });

  it('opens no peek when the pointer rests on the preview', async () => {
    await openWeek([review]);
    const phantom = startKeyboardMove();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      fireEvent.mouseOver(phantom);
      act(() => { vi.advanceTimersByTime(400); });
      expect(screen.queryByRole('dialog')).toBeNull();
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
