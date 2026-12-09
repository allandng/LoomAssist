/**
 * WS6 §3/§4 — keyboard navigation + move-mode for calendar event chips.
 *
 * FullCalendar v6 renders event pills that are unreachable by keyboard. This
 * hook layers a roving-tabindex list navigation and a WCAG 2.5.7-compliant
 * grab-move-drop over the grid without driving FC's pointer drag system:
 *
 *   • next / prev (j / k, registered in keybindConfig, dispatched by the Shell
 *     as `loom-event-nav`) walk the mounted occurrences chronologically. The
 *     focused chip gets tabindex="0" + a visible ring and is scrolled into view;
 *     all others get tabindex="-1". Selecting also syncs CalendarPage's
 *     selection highlight via `onSelect`.
 *   • Enter opens the pinned QuickPeek (WS5) on the focused chip; `e` (dispatched
 *     as `loom-event-edit`) opens the editor; Delete flows through the existing
 *     `loom-delete-selected` path since the chip is already selected.
 *   • ⌘/Ctrl + arrows enter move-mode: up/down = ±15 min, left/right = ∓/±1 day.
 *     A translucent FC background event previews the target; each step is
 *     announced politely. Enter hands the move to the page (`onCommitMove`),
 *     which writes it the way a drag does; Esc reverts through the shared
 *     escape stack so move-cancel outranks clear-selection.
 *
 * The hook owns no React state (all bookkeeping lives in refs) so its window
 * listeners mount once and never churn; the DOM element map is fed by
 * CalendarPage's `eventDidMount` / `eventWillUnmount`. It holds elements only:
 * FullCalendar keeps an element while its event moves or reloads, so the row
 * and times are read from FullCalendar's event each time they are used.
 */

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type FullCalendar from '@fullcalendar/react';
import type { Event } from '../types';
import { useModal } from '../contexts/ModalContext';
import { pushEscapeHandler } from '../lib/escapeStack';
import { announce } from '../lib/announce';

/** A mounted event as FullCalendar holds it now. */
interface EventNavEntry {
  el: HTMLElement;
  ev: Event;
  instanceDate?: string;
  start: Date;
  end: Date;
}

interface UseEventKeyNavOptions {
  /** Only active in FullCalendar views (not the custom Year grid). */
  active: boolean;
  calRef: RefObject<FullCalendar | null>;
  /** Sync CalendarPage's selection highlight to the roving chip (or clear it). */
  onSelect: (eventId: number | null) => void;
  /** Open the pinned, keyboard-focused QuickPeek (WS5 mechanism). */
  onOpenPeek: (ev: Event, el: HTMLElement) => void;
  /** Write a finished move. Resolves false when nothing was written. */
  onCommitMove: (move: KeyMove) => Promise<boolean>;
}

/** One date moved by keyboard, from its old times to its new ones. */
export interface KeyMove {
  ev: Event;
  instanceDate?: string;
  oldStart: Date;
  oldEnd: Date;
  newStart: Date;
  newEnd: Date;
}

const PHANTOM_ID = 'loom-kbmove-phantom';

function isTyping(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return !!el.isContentEditable;
}

const fmtTime = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtWeekday = (d: Date) => d.toLocaleDateString([], { weekday: 'long' });

export function useEventKeyNav(opts: UseEventKeyNavOptions) {
  const { openEventEditor } = useModal();

  // Latest opts kept in a ref so the once-mounted listeners never restale.
  const optsRef = useRef(opts);
  useEffect(() => { optsRef.current = opts; });

  const mapRef = useRef<Map<string, HTMLElement>>(new Map());
  const focusedIdRef = useRef<string | null>(null);
  const moveRef = useRef<
    | null
    | { fcId: string; ev: Event; instanceDate?: string; start: Date; end: Date; origStart: Date; origEnd: Date }
  >(null);
  const escPopRef = useRef<null | (() => void)>(null);
  const cancelMoveRef = useRef<() => void>(() => {});

  const registerEl = useCallback((fcId: string, el: HTMLElement) => {
    mapRef.current.set(fcId, el);
  }, []);
  const unregisterEl = useCallback((fcId: string) => {
    mapRef.current.delete(fcId);
    if (focusedIdRef.current === fcId) focusedIdRef.current = null;
  }, []);

  useEffect(() => {
    function entryOf(fcId: string | null): EventNavEntry | null {
      if (!fcId) return null;
      const el = mapRef.current.get(fcId);
      const event = optsRef.current.calRef.current?.getApi().getEventById(fcId);
      const ev = event?.extendedProps.event as Event | undefined;
      if (!el || !event || !ev || !event.start || !event.end) return null;
      return { el, ev, instanceDate: event.extendedProps.instanceDate, start: event.start, end: event.end };
    }

    // ---- roving focus ----
    function focusEntry(id: string, entry: EventNavEntry) {
      const prevId = focusedIdRef.current;
      if (prevId && prevId !== id) {
        const prev = mapRef.current.get(prevId);
        if (prev && document.contains(prev)) {
          prev.setAttribute('tabindex', '-1');
          prev.classList.remove('loom-event-kbfocus');
        }
      }
      focusedIdRef.current = id;
      entry.el.setAttribute('tabindex', '0');
      entry.el.classList.add('loom-event-kbfocus');
      entry.el.focus({ preventScroll: true });
      entry.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      optsRef.current.onSelect(entry.ev.id);
      announce(`${entry.ev.title}, ${fmtTime(entry.start)} to ${fmtTime(entry.end)}, ${fmtWeekday(entry.start)}`);
    }

    function navigate(delta: number) {
      const ordered = [...mapRef.current.keys()]
        .flatMap((id): [string, EventNavEntry][] => { const e = entryOf(id); return e ? [[id, e]] : []; })
        .sort((a, b) => a[1].start.getTime() - b[1].start.getTime());
      if (ordered.length === 0) return;
      const curIdx = ordered.findIndex(([id]) => id === focusedIdRef.current);
      let targetIdx: number;
      if (curIdx === -1) {
        // No current focus → jump to the next upcoming event from now.
        const now = Date.now();
        const up = ordered.findIndex(([, x]) => x.start.getTime() >= now);
        targetIdx = up === -1 ? (delta > 0 ? 0 : ordered.length - 1) : up;
      } else {
        targetIdx = Math.min(Math.max(curIdx + delta, 0), ordered.length - 1);
      }
      const [id, entry] = ordered[targetIdx];
      focusEntry(id, entry);
    }

    // ---- move mode ----
    function setPhantom(start: Date, end: Date, horiz: boolean) {
      const api = optsRef.current.calRef.current?.getApi();
      if (!api) return;
      const existing = api.getEventById(PHANTOM_ID);
      if (existing) existing.setDates(start, end);
      else api.addEvent({ id: PHANTOM_ID, start, end, display: 'background', classNames: ['loom-move-phantom'] });
      // Keep the preview on-screen when a day/week step crosses the visible range.
      if (horiz) api.gotoDate(start);
    }
    function clearPhantom() {
      optsRef.current.calRef.current?.getApi()?.getEventById(PHANTOM_ID)?.remove();
    }

    function endMoveCleanup() {
      clearPhantom();
      moveRef.current = null;
      escPopRef.current?.();
      escPopRef.current = null;
    }

    function cancelMove() {
      const m = moveRef.current;
      if (!m) return;
      const title = m.ev.title;
      endMoveCleanup();
      announce(`Move cancelled. ${title} reverted.`);
    }
    cancelMoveRef.current = cancelMove;

    async function commitMove() {
      const m = moveRef.current;
      if (!m) return;
      endMoveCleanup();
      const moved = await optsRef.current.onCommitMove({
        ev: m.ev, instanceDate: m.instanceDate,
        oldStart: m.origStart, oldEnd: m.origEnd, newStart: m.start, newEnd: m.end,
      });
      announce(moved
        ? `Moved ${m.ev.title} to ${fmtTime(m.start)}, ${fmtWeekday(m.start)}.`
        : `Move cancelled. ${m.ev.title} unchanged.`);
    }

    function stepMove(key: string) {
      let m = moveRef.current;
      if (!m) {
        const id = focusedIdRef.current;
        const f = entryOf(id);
        if (!id || !f) return;
        m = {
          fcId: id, ev: f.ev, instanceDate: f.instanceDate,
          start: new Date(f.start), end: new Date(f.end),
          origStart: new Date(f.start), origEnd: new Date(f.end),
        };
        moveRef.current = m;
        escPopRef.current = pushEscapeHandler(() => { cancelMove(); return true; });
      }
      const MIN = 60_000, DAY = 86_400_000;
      let horiz = false;
      if (key === 'ArrowUp')         { m.start = new Date(m.start.getTime() - 15 * MIN); m.end = new Date(m.end.getTime() - 15 * MIN); }
      else if (key === 'ArrowDown')  { m.start = new Date(m.start.getTime() + 15 * MIN); m.end = new Date(m.end.getTime() + 15 * MIN); }
      else if (key === 'ArrowLeft')  { m.start = new Date(m.start.getTime() - DAY); m.end = new Date(m.end.getTime() - DAY); horiz = true; }
      else if (key === 'ArrowRight') { m.start = new Date(m.start.getTime() + DAY); m.end = new Date(m.end.getTime() + DAY); horiz = true; }
      else return;
      setPhantom(m.start, m.end, horiz);
      announce(`${m.ev.title}, ${fmtTime(m.start)} to ${fmtTime(m.end)}, ${fmtWeekday(m.start)}`);
    }

    // ---- key + event listeners ----
    // A held Enter repeats its keydown. The repeats of the press that commits a
    // move land on the scope dialog's focused button and would answer it.
    let enterCommitted = false;
    function onKey(e: KeyboardEvent) {
      if (!optsRef.current.active || isTyping()) return;
      const cmd = e.metaKey || e.ctrlKey;
      const isArrow = e.key.startsWith('Arrow');

      if (cmd && isArrow) {
        // The focused view switcher cancels the arrows it uses. Enter is not
        // asked: FullCalendar cancels Enter on the chip this hook drives.
        if (e.defaultPrevented) return;
        if (!entryOf(focusedIdRef.current) && !moveRef.current) return;
        e.preventDefault();
        stepMove(e.key);
        return;
      }
      if (e.key === 'Enter') {
        if (!e.repeat) enterCommitted = false;
        else if (enterCommitted) { e.preventDefault(); return; }
        if (moveRef.current) { e.preventDefault(); enterCommitted = true; void commitMove(); return; }
        const focused = entryOf(focusedIdRef.current);
        if (focused && document.activeElement === focused.el) {
          e.preventDefault();
          optsRef.current.onOpenPeek(focused.ev, focused.el);
        }
      }
    }

    function onNav(e: globalThis.Event) {
      if (!optsRef.current.active || moveRef.current) return;
      const dir = (e as CustomEvent<{ dir?: string }>).detail?.dir;
      navigate(dir === 'prev' ? -1 : 1);
    }
    function onEdit() {
      if (!optsRef.current.active || moveRef.current) return;
      const f = entryOf(focusedIdRef.current);
      if (f) openEventEditor(f.ev, undefined, f.instanceDate);
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('loom-event-nav', onNav as EventListener);
    window.addEventListener('loom-event-edit', onEdit as EventListener);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('loom-event-nav', onNav as EventListener);
      window.removeEventListener('loom-event-edit', onEdit as EventListener);
      endMoveCleanup();
    };
  }, [openEventEditor]);

  // If the user leaves the FC views mid-move, abandon the pending move.
  useEffect(() => {
    if (!opts.active && moveRef.current) cancelMoveRef.current();
  }, [opts.active]);

  return { registerEl, unregisterEl };
}
