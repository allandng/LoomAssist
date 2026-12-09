import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import type {
  EventApi, EventDropArg, EventClickArg, EventHoveringArg, DateSelectArg, EventContentArg, DateSpanApi, DayHeaderContentArg,
  EventMountArg, DayCellMountArg, DatesSetArg,
} from '@fullcalendar/core';
import type { EventResizeDoneArg, EventDragStartArg, EventResizeStartArg } from '@fullcalendar/interaction';
import styles from './CalendarPage.module.css';
import { Page, IconButton, EmptyState, Icons, confirm } from '../components/ui';
import { CalendarSidebar } from '../components/calendar/CalendarSidebar';
import { QuickPeek } from '../components/calendar/QuickPeek';
import { WellnessToast, isWellnessDismissed } from '../components/calendar/WellnessToast';
import {
  ExamClusterBanner,
  getClusterEventIds,
  isClusterDismissed,
  markClusterDismissed,
} from '../components/calendar/ExamClusterBanner';
import { ProcrastinationToast } from '../components/calendar/ProcrastinationToast';
import { WarningStack } from '../components/calendar/WarningStack';
import { YearView } from '../components/calendar/YearView';
import { DragShader, type DragState, type SelectRange } from '../components/calendar/DragShader';
import { QuickCreatePopover, type QuickCreateAnchor } from '../components/calendar/QuickCreatePopover';
import { SelectionBar } from '../components/calendar/SelectionBar';
import { DayHeader } from '../components/calendar/DayHeader';
import { deadlineChip } from '../components/calendar/deadlineChip';
import { templateWeek, weekTemplateBlocks } from '../components/calendar/weekTemplate';
import { emptyStateCopy } from '../components/calendar/emptyState';
import { FC_SHORT_TIME, shortTime } from '../components/calendar/timeFormat';
import { TodayLineFreshness } from '../components/calendar/TodayLineFreshness';
import {
  filterCounts as countFilters, keepThisWeek, localDay, occurrencesOf, occurrenceWithRow, type Occurrence,
} from '../components/calendar/occurrences';
import {
  changeFromFC, planDelete, planDuplicate, planOccurrenceChange, planSnooze,
  type EventOp, type OccurrenceChange, type RecurrenceScope,
} from '../components/calendar/recurrenceEdit';
import { applyOps, undoableBatch } from '../components/calendar/eventOps';
import { useScopeDialog } from '../components/calendar/useScopeDialog';
import { deletePrompt, nextSelection } from '../components/calendar/selection';
import { initialPanelOpen, PANEL_MIN_WIDTH } from '../components/calendar/panelState';
import { syncBadge as buildSyncBadge } from '../components/calendar/syncBadge';
import { gridOverlay, type LoadState } from '../components/calendar/loadState';
import { useSync } from '../contexts/SyncContext';
import { useCalendarNav } from '../contexts/CalendarNavContext';
import { useUndo } from '../contexts/UndoContext';
import { useModal } from '../contexts/ModalContext';
import { pushEscapeHandler } from '../lib/escapeStack';
import { serviceError } from '../lib/serviceError';
import { useReminders } from '../hooks/useReminders';
import { useEventKeyNav } from '../hooks/useEventKeyNav';
import { useStableHandler } from '../hooks/useStableHandler';
import { useEventEndPrompts, type EndedOccurrence } from '../hooks/useEventEndPrompts';
import { useIsVisibleRef } from '../hooks/usePageVisibility';
import { TakeawayToast } from '../components/calendar/TakeawayToast';
import { buildFCEvents, parseChecklist, timelineColor, toFCEvents } from '../lib/eventUtils';
import {
  listEvents, createEvent, updateEvent, clockEvent,
  listCalendars, createCalendar, updateCalendar, deleteCalendar,
  listTemplates, createTemplate, deleteTemplate,
  analyzeSchedule,
  detectExamClusters,
  getProcrastinationRadar,
  findFreeSlots,
  listTimeBlockTemplates,
  createTimeBlockTemplate,
  deleteTimeBlockTemplate,
  applyTimeBlockTemplate,
  getMissedEvents,
  exportTimelinesICS,
} from '../api';
import type { FreeSlot } from '../types';
import type {
  Event, Calendar, CalendarCreate, EventTemplate, EventCreate, TimeBlockTemplate, TimeBlockDef,
  ProcrastinationWarning, WellnessWarning,
} from '../types';
import { getDismissed, dismiss as dismissRadar } from '../lib/radarDismissals';
import { checkSleepWindow } from '../lib/sleepWindow';
import { useNotifications, buildMutationToast } from '../store/notifications';

// ---- FullCalendar view name map ----
const FC_VIEW: Record<string, string> = {
  Month: 'dayGridMonth', Week: 'timeGridWeek', Day: 'timeGridDay', Agenda: 'listWeek',
};

const PANEL_KEY = 'loom:panel:calendar';
const EMPTY_DISMISS_KEY = 'loom_calendar_empty_dismissed';

// Module-level cache of the deadline-chip threshold (days). Read once at module
// load instead of on every EventPill render; refreshed when another window
// changes the setting via the `storage` event.
let deadlineChipDays = Number(localStorage.getItem('loom_deadline_chip_days') ?? 3);
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'loom_deadline_chip_days' || e.key === null) {
      deadlineChipDays = Number(localStorage.getItem('loom_deadline_chip_days') ?? 3);
    }
  });
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'timelines';

// The LoomAssist row behind a FullCalendar event. FullCalendar also draws
// events that have none: the select mirror of a slot click or drag-to-create,
// and the keyboard-move preview. Every hook reads the row through here.
const rowOf = (event: EventApi): Event | undefined => event.extendedProps.event;

const clockTime = (d: Date | null) => (d ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/** An event's accessible name, from what FullCalendar holds for it now. */
function eventLabel(event: EventApi, ev: Event): string {
  const { isPrepBlock, timelineName } = event.extendedProps;
  return `${isPrepBlock ? 'Prep, ' : ''}${ev.title}, ${clockTime(event.start)} to ${clockTime(event.end)}`
    + `${timelineName ? `, ${timelineName}` : ''}${ev.is_recurring ? ', recurring' : ''}`;
}

// ---- FullCalendar options ----
// FullCalendar resets its options whenever a prop changes identity, and a reset
// during a drag makes it read the drop as a move to another calendar: it fires
// no eventDrop and nothing saves. So every prop keeps its identity: constants
// live here, handlers go through useStableHandler, and the draw callbacks
// (eventContent, eventClassNames) change only with what they draw from.
const FC_PLUGINS = [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin];
// Descriptive a11y hints ($0 = FC's view-unit / button-text placeholder).
const FC_BUTTON_HINTS = { prev: 'Previous $0', next: 'Next $0', today: 'This $0' };

function labelDayCell(info: DayCellMountArg) {
  info.el.setAttribute('aria-label', info.date.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
}

// ---- EventPill rendered inside FullCalendar ----
// Anatomy: [time] [title] [chips]. The grid template in CalendarPage.module.css
// lays these out as one row (month / agenda / short events) or as title over
// time + chips (taller time-grid events). `--tl` is the only inline value.
function EventPill({ info, ev, timelines }: { info: EventContentArg; ev: Event; timelines: Calendar[] }) {
  const isPrepBlock = !!info.event.extendedProps.isPrepBlock;
  const color = timelineColor(timelines, ev.calendar_id);
  const checklist = parseChecklist(ev.checklist);
  const doneCount = checklist.filter(c => c.done).length;
  const isClockedIn = !!ev.actual_start && !ev.actual_end;
  const startStr = info.event.start && !info.event.allDay
    ? shortTime(info.event.start)
    : '';

  const chip = isPrepBlock ? null : deadlineChip(ev.title, info.event.start, new Date(), deadlineChipDays);

  return (
    <div
      className={`${styles.pill}${isPrepBlock ? ` ${styles.prepPill}` : ''}`}
      style={{ '--tl': color } as React.CSSProperties}
      draggable={!isPrepBlock}
      onDragStart={isPrepBlock ? undefined : (e => {
        e.dataTransfer.setData(
          'application/loom-event',
          JSON.stringify({ id: ev.id, title: ev.title }),
        );
        e.dataTransfer.effectAllowed = 'copy';
      })}
    >
      <span className={styles.pillTime}>{startStr}</span>
      <span className={styles.pillTitle}>
        {isPrepBlock ? `Prep · ${ev.title}` : info.event.title}
      </span>
      <span className={styles.pillChips}>
        {!isPrepBlock && ev.travel_time_minutes && ev.travel_time_minutes > 0 ? (
          <span className={styles.travelChip} title={`${ev.travel_time_minutes} min travel buffer`}>→ {ev.travel_time_minutes}m</span>
        ) : null}
        {!isPrepBlock && checklist.length > 0 && (
          <span className={styles.pillChk}>{doneCount}/{checklist.length}</span>
        )}
        {!isPrepBlock && isClockedIn && <span className={styles.clockDot} aria-label="Tracking active" />}
        {chip && (
          <span className={`${styles.deadlineChip}${chip.urgent ? ` ${styles.deadlineChipUrgent}` : ''}`} title={`Starts in ${chip.label}`}>
            {chip.label}
          </span>
        )}
      </span>
    </div>
  );
}

// Module-scoped flag for the "Missed → Reschedule" recovery flow. Set when the
// user clicks Reschedule in MissedEventsModal; consumed when the editor closes
// (either path — save or cancel) by the modal-name transition watcher, which
// refetches the missed list and re-opens the modal. Module-scoped so it is
// independent of component-instance lifetime.
let pendingMissedRecovery = false;

export function CalendarPage() {
  const calRef = useRef<FullCalendar>(null);
  const pendingDateRef = useRef<Date | null>(null);
  const location = useLocation();
  const nav = useCalendarNav();
  const { push: pushUndo, undo: undoLast } = useUndo();
  const {
    openEventEditor, openAvailability, openICSImport, openSyllabus, openTimeBlockTemplate, openMissedEvents, openTimelineEditor, openTemplateManager, modal,
  } = useModal();
  const { addNotification } = useNotifications();
  const [askScope, scopeDialog] = useScopeDialog();

  // Data
  const [events, setEvents] = useState<Event[]>([]);
  const [timelines, setTimelines] = useState<Calendar[]>([]);
  const [templates, setTemplates] = useState<EventTemplate[]>([]);
  const [timeBlockTemplates, setTimeBlockTemplates] = useState<TimeBlockTemplate[]>([]);
  const [hiddenTimelineIds, setHiddenTimelineIds] = useState<Set<number>>(new Set());
  const [activeFilters, setActiveFilters] = useState<Set<string>>(new Set());
  // Selected dates, by FullCalendar id: one date of a series is its own entry.
  const [selectedEventIds, setSelectedEventIds] = useState<Set<string>>(new Set());
  // Mini-calendar anchor (period start), selected date (FC's current date) and
  // the main view's visible range (band).
  const [miniAnchor, setMiniAnchor] = useState<Date>(() => new Date());
  const [miniSelected, setMiniSelected] = useState<Date | null>(() => new Date());
  const [miniRange, setMiniRange] = useState<{ start: Date; end: Date } | null>(null);
  const [wellness, setWellness] = useState<{ date: string; message: string } | null>(null);
  // The detector emits at most one disjoint cluster today; the array shape on
  // /schedule/* allows more, so we render the first non-dismissed one.
  const [examClusterWarning, setExamClusterWarning] = useState<WellnessWarning | null>(null);
  const [radar, setRadar] = useState<ProcrastinationWarning[]>([]);
  const [radarDismissed, setRadarDismissed] = useState<Record<number, string>>(() => getDismissed());

  // Missed events (loaded on mount; refreshed via the nav.reload() handoff)
  const [missedItems, setMissedItems] = useState<Event[]>([]);
  const [missedTruncated, setMissedTruncated] = useState(false);
  const prevModalNameRef = useRef<typeof modal.name>(modal.name);

  // Sync state — the label is derived on render; `syncTick` re-renders it every 30s.
  // Load state of the last fetch, and whether any fetch has succeeded yet.
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loaded, setLoaded] = useState(false);
  // Why each list failed its last load (serviceError copy), null when it loaded.
  const [loadErrors, setLoadErrors] = useState<Record<'events' | 'timelines' | 'templates', string | null>>(
    { events: null, timelines: null, templates: null },
  );
  // The sync pill speaks only for real connections (hidden in local mode);
  // `syncTick` re-renders its relative time every 30s.
  const { connections } = useSync();
  const [, setSyncTick] = useState(0);
  const syncBadge = buildSyncBadge(loadState, connections);

  // Year view cursor. Derived from FC's current date unless the user paged
  // years with the TopBar chevrons / wheel (override), which any FC navigation
  // clears again.
  const [yearOverride, setYearOverride] = useState<number | null>(null);
  const yearCursor = yearOverride ?? miniSelected?.getFullYear() ?? new Date().getFullYear();

  // Drag shader
  const [dragging, setDragging] = useState<DragState | null>(null);
  // Drag-to-select tint
  const [selectRange, setSelectRange] = useState<SelectRange | null>(null);
  const dragShaderEnabled = localStorage.getItem('loom_drag_shader_enabled') !== 'false';
  // Plain-scroll period paging is opt-out. Read once (route remounts).
  const wheelNavEnabled = localStorage.getItem('loom_wheel_nav') !== 'false';
  // Element dimmed as the drag "ghost at origin"; cleared on drag stop.
  const dragSourceElRef = useRef<HTMLElement | null>(null);

  // Quick-create popover anchored to the drag/click selection.
  const [quickCreate, setQuickCreate] = useState<
    { start: Date; end: Date; allDay: boolean; anchor: QuickCreateAnchor } | null
  >(null);

  // Past-event dimming (opt-out). Read once on mount so a Settings toggle
  // takes effect the next time the calendar is navigated to (this route
  // remounts), without a localStorage read per pill.
  const dimPast = useMemo(() => localStorage.getItem('loom_dim_past') !== 'false', []);

  // Empty-range overlay (dismissible for the session).
  const [emptyDismissed, setEmptyDismissed] = useState(() => sessionStorage.getItem(EMPTY_DISMISS_KEY) === '1');
  const dismissEmpty = useCallback(() => {
    sessionStorage.setItem(EMPTY_DISMISS_KEY, '1');
    setEmptyDismissed(true);
  }, []);

  // Weekend-wash toggle → body class the grid CSS keys off. Applied on mount
  // so it survives a boot where Settings was never opened.
  useEffect(() => {
    const washOn = localStorage.getItem('loom_weekend_wash') !== 'false';
    document.body.classList.toggle('loom-no-weekend-wash', !washOn);
  }, []);

  // QuickPeek state. A hover peek is passive; a single click pins an interactive
  // one. `anchorEl` is the originating pill — focus returns to it on Esc.
  // `occ` is the date it opened on; `event` is the row, refreshed by peek edits.
  const [peek, setPeek] = useState<
    { event: Event; occ: Occurrence | null; x: number; y: number; pinned: boolean; keyboard: boolean; anchorEl: HTMLElement | null } | null
  >(null);
  const peekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Double-click detection (timestamp-based — no 200ms selection delay: a single
  // click selects immediately, a second within the window opens the editor).
  const lastClickTimeRef = useRef<number>(0);
  const lastClickedIdRef = useRef<string | null>(null);

  // Context panel collapse — persisted under loom:panel:calendar; the shell can
  // toggle it through the `loom-panel-toggle` window event.
  const [panelOpen, setPanelOpen] = useState<boolean>(() => initialPanelOpen(localStorage.getItem(PANEL_KEY), window.innerWidth));
  // Until the user picks, the panel follows the window across the 1200px line.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(`(min-width: ${PANEL_MIN_WIDTH}px)`);
    const onChange = () => { if (localStorage.getItem(PANEL_KEY) === null) setPanelOpen(mq.matches); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const togglePanel = useCallback(() => {
    setPanelOpen(prev => {
      const next = !prev;
      localStorage.setItem(PANEL_KEY, next ? 'open' : 'closed');
      return next;
    });
  }, []);
  useEffect(() => {
    const handler = (e: globalThis.Event) => {
      const page = (e as CustomEvent<{ page?: string }>).detail?.page;
      if (page && page !== 'calendar') return;
      togglePanel();
    };
    window.addEventListener('loom-panel-toggle', handler as EventListener);
    return () => window.removeEventListener('loom-panel-toggle', handler as EventListener);
  }, [togglePanel]);

  // Scroll-wheel zoom
  const mainRef = useRef<HTMLDivElement>(null);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ---- Load data ----
  // Each list settles on its own, so one failed request leaves the others on
  // screen. The grid waits on the events; the panel says which list is missing.
  const loadAll = useCallback((isFirst = false) => Promise.allSettled([
    listEvents(), listCalendars(), listTemplates(), listTimeBlockTemplates(),
  ]).then(([evs, cals, tpls, tbtpls]) => {
    if (cals.status === 'fulfilled') setTimelines(cals.value);
    if (tpls.status === 'fulfilled') setTemplates(tpls.value);
    if (tbtpls.status === 'fulfilled') setTimeBlockTemplates(tbtpls.value);
    const templatesFailed = [tpls, tbtpls].find((r): r is PromiseRejectedResult => r.status === 'rejected');
    setLoadErrors({
      events: evs.status === 'rejected' ? serviceError('Events did not load.', evs.reason) : null,
      timelines: cals.status === 'rejected' ? serviceError('Timelines did not load.', cals.reason) : null,
      templates: templatesFailed ? serviceError('Templates did not load.', templatesFailed.reason) : null,
    });
    if (evs.status === 'rejected') {
      setLoadState('error');
      return;
    }
    setEvents(evs.value);
    setLoaded(true);
    setLoadState('ready');

    // Wellness analysis (run after first load). Splits the response: cluster
    // warnings → ExamClusterBanner; everything else → WellnessToast.
    // Subsequent mutations re-detect via the cheap /schedule/detect-clusters
    // endpoint (see effect below).
    if (isFirst) {
      analyzeSchedule(evs.value.map(e => ({ id: e.id, title: e.title, start_time: e.start_time, end_time: e.end_time }))).then(result => {
        const llm = result.warnings.find(w => w.kind !== 'exam_cluster');
        if (llm) {
          // The local day: toISOString's UTC day names tomorrow in the evening west of Greenwich.
          const today = localDay(new Date());
          if (!isWellnessDismissed(today, llm.message)) setWellness({ date: today, message: llm.message });
        }
        const cluster = result.warnings.find(w => w.kind === 'exam_cluster') ?? null;
        setExamClusterWarning(cluster);
      }).catch(() => {});
    }

    // Procrastination Radar — cheap SQL, refresh every loadAll so warnings
    // disappear the moment a study block is scheduled.
    getProcrastinationRadar()
      .then(result => setRadar(result.warnings ?? []))
      .catch(() => {});
  }), []);
  const retryLoad = useCallback(() => { setLoadState('loading'); void loadAll(true); }, [loadAll]);

  useEffect(() => { void loadAll(true); }, [loadAll]);

  // Refresh the "missed" list state (panel count) without reopening any modal.
  const refreshMissedState = useCallback(async () => {
    try {
      const { items, truncated } = await getMissedEvents();
      setMissedItems(items);
      setMissedTruncated(truncated);
    } catch { /* silently ignore — panel shows empty state */ }
  }, []);

  // Register the imperative refetch. Save/voice paths call nav.reload()
  // instead of remounting the whole page (which discarded scroll/view/selection).
  useEffect(() => {
    nav.registerReload(async () => {
      await loadAll();
      await refreshMissedState();
    });
    // Clear on unmount so a modal saving from another page can't fire this
    // instance's (now stale) loader.
    return () => { nav.registerReload(() => {}); };
  }, [nav, loadAll, refreshMissedState]);

  // Mutation-triggered exam-cluster detection. Skips the very first non-empty
  // events render (analyzeSchedule already seeds the banner on initial load).
  // Debounced 250ms so drag-resize churn doesn't fire a request per pixel.
  const seenInitialEventsRef = useRef(false);
  const detectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (events.length === 0) return;
    if (!seenInitialEventsRef.current) {
      seenInitialEventsRef.current = true;
      return;
    }
    if (detectTimeoutRef.current) clearTimeout(detectTimeoutRef.current);
    detectTimeoutRef.current = setTimeout(() => {
      detectExamClusters(events.map(e => ({
        id: e.id, title: e.title, start_time: e.start_time, end_time: e.end_time,
      }))).then(result => {
        const cluster = result.warnings.find(w => w.kind === 'exam_cluster') ?? null;
        setExamClusterWarning(cluster);
      }).catch(() => {});
    }, 250);
    return () => { if (detectTimeoutRef.current) clearTimeout(detectTimeoutRef.current); };
  }, [events]);

  // Sync label refresh every 30 seconds (only while the tab is visible), and
  // mirror it to the shell so the TopBar can show the same status.
  const syncLabelVisibleRef = useIsVisibleRef();
  useEffect(() => {
    const id = setInterval(() => {
      if (!syncLabelVisibleRef.current) return;
      setSyncTick(t => t + 1);
    }, 30_000);
    return () => clearInterval(id);
  }, [syncLabelVisibleRef]);

  // Mirror the panel's sync badge into the shell (TopBar) via CalendarNavContext.
  // Depend on the stable setter, never on the whole `nav` object: setting the
  // status re-creates that object, and a cleanup keyed on it would clear and
  // re-set the status on every render (an update loop through FullCalendar).
  const { setSyncStatus: pushSyncStatus } = nav;
  const syncBadgeLabel = syncBadge?.label ?? null;
  const syncBadgeError = syncBadge?.error ?? false;
  useEffect(() => {
    pushSyncStatus(syncBadgeLabel === null ? null : { label: syncBadgeLabel, error: syncBadgeError });
  }, [pushSyncStatus, syncBadgeLabel, syncBadgeError]);
  useEffect(() => () => { pushSyncStatus(null); }, [pushSyncStatus]);

  // Wire the TopBar's nav actions. FullCalendar views hand the API through;
  // Year view (a custom component) pages the year cursor instead.
  useEffect(() => {
    const api = calRef.current?.getApi();
    if (nav.view === 'Year') {
      const cleanup = nav.registerActions({
        prev:       () => setYearOverride(y => (y ?? yearCursor) - 1),
        next:       () => setYearOverride(y => (y ?? yearCursor) + 1),
        today:      () => setYearOverride(new Date().getFullYear()),
        changeView: (v) => { if (api) { api.changeView(v); nav.setDateLabel(api.view.title); } },
      });
      nav.setDateLabel(String(yearCursor));
      return cleanup;
    }
    if (!api) return;
    const cleanup = nav.registerActions({
      prev:       () => { api.prev();  nav.setDateLabel(api.view.title); },
      next:       () => { api.next();  nav.setDateLabel(api.view.title); },
      today:      () => { api.today(); nav.setDateLabel(api.view.title); },
      changeView: (v) => { api.changeView(v); nav.setDateLabel(api.view.title); },
    });
    nav.setDateLabel(api.view.title);
    return cleanup;
  }, [nav, yearCursor]);

  // Sync view prop → FullCalendar
  useEffect(() => {
    const api = calRef.current?.getApi();
    if (!api) return;
    const fc = FC_VIEW[nav.view];
    if (fc && api.view.type !== fc) {
      api.changeView(fc);
      nav.setDateLabel(api.view.title);
    }
  }, [nav]);

  // When leaving Year view, apply any pending date navigation
  useEffect(() => {
    if (nav.view === 'Year' || !pendingDateRef.current) return;
    const api = calRef.current?.getApi();
    if (!api) return;
    api.gotoDate(pendingDateRef.current);
    nav.setDateLabel(api.view.title);
    pendingDateRef.current = null;
  }, [nav]);

  // Cross-page navigation bridge: Home hands off via route state `{ date, view }`.
  // Consumed once on mount.
  useEffect(() => {
    const st = location.state as { date?: string; view?: string } | null;
    if (!st?.date) return;
    pendingDateRef.current = new Date(st.date);
    const viewReq = st.view;
    if (viewReq === 'Day' || viewReq === 'Week' || viewReq === 'Month' || viewReq === 'Agenda') {
      nav.setView(viewReq);
    } else {
      // Same view; trigger the apply effect manually
      const api = calRef.current?.getApi();
      if (api) {
        api.gotoDate(pendingDateRef.current);
        nav.setDateLabel(api.view.title);
        pendingDateRef.current = null;
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleYearDayClick = useCallback((date: Date) => {
    pendingDateRef.current = date;
    setYearOverride(null);
    nav.setView('Day');
  }, [nav]);

  const handleYearMonthClick = useCallback((date: Date) => {
    pendingDateRef.current = date;
    setYearOverride(null);
    nav.setView('Month');
  }, [nav]);

  // Mini-calendar: single click moves the anchor date without changing the view
  // type; double-click drops into Day view.
  const handleMiniPick = useCallback((date: Date) => {
    setYearOverride(null);
    if (nav.view === 'Year') {
      pendingDateRef.current = date;
      nav.setView('Month');
      return;
    }
    const api = calRef.current?.getApi();
    if (api) {
      api.gotoDate(date);
      nav.setDateLabel(api.view.title);
      setMiniAnchor(api.view.currentStart);
      setMiniSelected(date);
    }
  }, [nav]);

  const handleMiniPickDay = useCallback((date: Date) => {
    pendingDateRef.current = date;
    setYearOverride(null);
    nav.setView('Day');
  }, [nav]);

  const handleFindFreeSlots = useCallback(async (durationMins: number, workingStart: number, workingEnd: number): Promise<FreeSlot[]> => {
    const now = new Date();
    const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const result = await findFreeSlots({
      window_start: now.toISOString(),
      window_end: weekEnd.toISOString(),
      duration_minutes: durationMins,
      working_hours_start: workingStart,
      working_hours_end: workingEnd,
    });
    return result.slots;
  }, []);

  const handleScheduleSlot = useCallback((startISO: string, endISO: string) => {
    openEventEditor(null, undefined, undefined, startISO, endISO);
  }, [openEventEditor]);

  // ── Missed events ────────────────────────────────────────────────
  const handleRecoverReschedule = useCallback((ev: Event, suggestedStart: string | null, suggestedEnd: string | null) => {
    pendingMissedRecovery = true;
    openEventEditor(ev, undefined, undefined, suggestedStart ?? undefined, suggestedEnd ?? undefined);
  }, [openEventEditor]);

  const handleOpenMissed = useCallback(() => {
    openMissedEvents(missedItems, missedTruncated, handleRecoverReschedule);
  }, [openMissedEvents, missedItems, missedTruncated, handleRecoverReschedule]);

  // Initial mount fetch of the missed list (drives the panel count).
  useEffect(() => {
    let cancelled = false;
    getMissedEvents()
      .then(({ items, truncated }) => {
        if (cancelled) return;
        setMissedItems(items);
        setMissedTruncated(truncated);
      })
      .catch(() => { /* silently ignore — panel shows empty state */ });
    return () => { cancelled = true; };
  }, []);

  // Missed-recovery re-open. The page no longer remounts on save, so both the
  // save and cancel paths converge here: when the editor closes with a recovery
  // in flight, fetch the *fresh* missed list (the saved event's missed_at was
  // auto-cleared, so it drops out) and re-open the modal.
  useEffect(() => {
    const prev = prevModalNameRef.current;
    prevModalNameRef.current = modal.name;
    if (prev === 'event-editor' && modal.name === null && pendingMissedRecovery) {
      pendingMissedRecovery = false;
      getMissedEvents()
        .then(({ items, truncated }) => {
          setMissedItems(items);
          setMissedTruncated(truncated);
          if (items.length > 0) {
            openMissedEvents(items, truncated, handleRecoverReschedule);
          }
        })
        .catch(() => { /* silently ignore */ });
    }
  }, [modal.name, openMissedEvents, handleRecoverReschedule]);

  // Ctrl/Cmd + scroll-wheel zoom (cycles dayGridMonth ↔ timeGridWeek ↔ timeGridDay)
  // Plain scroll on non-time-grid views navigates prev/next period.
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const ZOOM_VIEWS = ['dayGridMonth', 'timeGridWeek', 'timeGridDay'] as const;
    type ZV = typeof ZOOM_VIEWS[number];
    // Views where vertical scroll is used for hours — skip plain-scroll nav there.
    const TIME_GRID = new Set(['timeGridWeek', 'timeGridDay']);

    const handler = (e: WheelEvent) => {
      if (wheelTimerRef.current) return; // debounce
      // Year view owns its own wheel paging.
      if (nav.view === 'Year') return;

      const api = calRef.current?.getApi();
      if (!api) return;
      const viewType = api.view.type;

      if (e.ctrlKey || e.metaKey) {
        // Zoom: change view granularity
        e.preventDefault();
        const idx = ZOOM_VIEWS.indexOf(viewType as ZV);
        const safeIdx = idx === -1 ? 0 : idx;
        const nextIdx = e.deltaY < 0
          ? Math.min(safeIdx + 1, ZOOM_VIEWS.length - 1)
          : Math.max(safeIdx - 1, 0);
        if (nextIdx !== safeIdx) {
          api.changeView(ZOOM_VIEWS[nextIdx]);
          nav.setDateLabel(api.view.title);
        }
      } else if (!TIME_GRID.has(viewType) && wheelNavEnabled) {
        // Plain scroll on month/agenda/list: navigate prev/next period
        e.preventDefault();
        if (e.deltaY > 0) {
          api.next();
        } else {
          api.prev();
        }
        nav.setDateLabel(api.view.title);
      } else {
        // Time-grid views (native hour scrolling) or wheel-nav disabled.
        return;
      }

      // One period per gesture; 250ms lockout beats 150ms's overshoot.
      wheelTimerRef.current = setTimeout(() => { wheelTimerRef.current = null; }, 250);
    };

    el.addEventListener('wheel', handler, { passive: false });
    return () => {
      el.removeEventListener('wheel', handler);
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    };
  }, [nav, wheelNavEnabled]);

  // Clear any pending peek show/hide timers on unmount.
  useEffect(() => () => {
    if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
    if (peekHideTimerRef.current) clearTimeout(peekHideTimerRef.current);
  }, []);

  // ---- Computed FC events ----
  // A series is one row; every count, dot and filter below works on its dates.
  // "This week" is judged per date, so it filters after expansion.
  const fcEvents = useMemo(() => {
    const inputs = buildFCEvents(events, timelines, hiddenTimelineIds, activeFilters);
    return activeFilters.has('thisweek') ? keepThisWeek(inputs, new Date()) : inputs;
  }, [events, timelines, hiddenTimelineIds, activeFilters]);
  const visibleOccurrences = useMemo(() => occurrencesOf(fcEvents), [fcEvents]);
  const allOccurrences = useMemo(
    () => occurrencesOf(events.flatMap(e => toFCEvents(e, timelines))),
    [events, timelines],
  );

  const occurrenceById = useMemo(() => new Map(visibleOccurrences.map(o => [o.id, o])), [visibleOccurrences]);
  const occurrenceByIdRef = useRef(occurrenceById);
  useEffect(() => { occurrenceByIdRef.current = occurrenceById; }, [occurrenceById]);
  // The date a pill stands for. A prep block stands for its lecture's date.
  const findOccurrence = useCallback(
    (fcId: string | undefined) => (fcId ? occurrenceByIdRef.current.get(fcId.replace(/_prep$/, '')) ?? null : null),
    [],
  );

  // Does the visible range hold any occurrence? Drives the empty-state overlay.
  const rangeHasEvents = useMemo(() => {
    if (nav.view === 'Year') return visibleOccurrences.some(o => o.start.getFullYear() === yearCursor);
    if (!miniRange) return true;
    return visibleOccurrences.some(o => o.start >= miniRange.start && o.start < miniRange.end);
  }, [visibleOccurrences, miniRange, nav.view, yearCursor]);

  // Selected dates still on the grid. A date that moved or was deleted drops out.
  const selectedOccurrences = useMemo(
    () => [...selectedEventIds].flatMap(id => occurrenceById.get(id) ?? []),
    [selectedEventIds, occurrenceById],
  );

  // ---- Filter counts ----
  const filterCounts = useMemo(() => countFilters(events, allOccurrences, new Date()), [events, allOccurrences]);

  const eventCountByTimeline = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const e of events) counts[e.calendar_id] = (counts[e.calendar_id] ?? 0) + 1;
    return counts;
  }, [events]);

  // Reminders
  useReminders(events, addNotification);

  // Class-day journal prompts (lectures, labs, office hours)
  const [activeTakeaway, setActiveTakeaway] = useState<EndedOccurrence | null>(null);
  const handleEnded = useCallback((occ: EndedOccurrence) => {
    setActiveTakeaway((current) => current ?? occ);
  }, []);
  useEventEndPrompts(events, handleEnded);

  // ---- Handlers ----
  const toggleTimeline = useCallback((id: number) => {
    setHiddenTimelineIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleFilter = useCallback((f: string) => {
    setActiveFilters(prev => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f); else next.add(f);
      return next;
    });
  }, []);

  // ---- FullCalendar event handlers ----

  // Run planned writes and record them as one undo step. A failed write rolls
  // back the ones before it and throws, so nothing half-done reaches the stack.
  const runOps = useCallback(async (ops: EventOp[], label: string) => {
    const applied = await applyOps(ops);
    pushUndo({
      label,
      undo: async () => { await applied.undo(); await loadAll(); },
      redo: async () => { await applied.redo(); await loadAll(); },
    });
    await loadAll();
  }, [pushUndo, loadAll]);

  // A change to one date of a repeating event: this date only, or every date
  // the same way. A one-off event is its own row and needs no question.
  const pickScope = useCallback(async (
    verb: 'Move' | 'Change', ev: Event, instanceDate: string | undefined, change: OccurrenceChange,
  ): Promise<RecurrenceScope | null> => {
    if (!ev.is_recurring || !instanceDate) return 'all';
    const everyDate = planOccurrenceChange(ev, instanceDate, change, 'all');
    return askScope({
      title: `${verb} "${ev.title}"?`,
      description: `"${ev.title}" repeats. ${verb} only this date, or every date the same way?`,
      allUnavailable: everyDate
        ? undefined
        : 'Only this date can change this way. Applied to every date, some dates would cross into another day.',
    });
  }, [askScope]);

  const warnSleepWindow = useCallback((change: OccurrenceChange) => {
    const sw = checkSleepWindow(change.newStart.toISOString(), change.newEnd.toISOString(), !!change.allDay);
    if (!sw) return;
    addNotification({
      type: 'warning',
      title: 'Past sleep window',
      message: sw.message,
      collapseKey: 'sleep-window',
      autoRemoveMs: 6000,
    });
  }, [addNotification]);

  // A drag or resize holds the pointer, and the change it makes reaches the
  // grid's data only once it is written. No hover peek opens meanwhile: the
  // peek would show the old time.
  const pointerDragRef = useRef(false);
  const changesInFlightRef = useRef(0);
  const peekHeldBack = () => pointerDragRef.current || changesInFlightRef.current > 0;

  // Drag, resize and keyboard move all change an event's times this one way:
  // a repeating event asks which dates, then the plan runs as one undo step.
  // Resolves false when nothing was written (cancelled, impossible or failed).
  const changeOccurrence = useCallback(async (
    action: 'Move' | 'Resize', ev: Event, instanceDate: string | undefined, change: OccurrenceChange,
  ): Promise<boolean> => {
    changesInFlightRef.current++;
    try {
      const scope = await pickScope(action === 'Move' ? 'Move' : 'Change', ev, instanceDate, change);
      const ops = scope && planOccurrenceChange(ev, instanceDate, change, scope);
      if (!ops) return false;
      await runOps(ops, `${action} "${ev.title}"`);
      warnSleepWindow(change);
      return true;
    } catch {
      addNotification({ type: 'error', title: `${action} failed`, message: 'Could not update event.' });
      return false;
    } finally {
      changesInFlightRef.current--;
    }
  }, [runOps, pickScope, warnSleepWindow, addNotification]);

  // Keyboard event navigation + move-mode. Roving focus over the mounted
  // occurrences (fed by eventDidMount/eventWillUnmount below); selecting syncs
  // the highlight, Enter opens the pinned keyboard peek, and a finished move
  // runs like a drag. A keyboard move never changes all-day.
  const { registerEl, unregisterEl } = useEventKeyNav({
    active: nav.view !== 'Year',
    calRef,
    // The hook reports the row id; the focused pill carries the date's own id.
    onSelect: (id) => {
      if (id == null) { setSelectedEventIds(new Set()); return; }
      const fcId = (document.activeElement as HTMLElement | null)?.dataset.fcId;
      const ofThisRow = fcId === String(id) || !!fcId?.startsWith(`${id}_`);
      setSelectedEventIds(new Set([ofThisRow ? fcId! : String(id)]));
    },
    onOpenPeek: (ev, el) => {
      const r = el.getBoundingClientRect();
      setPeek({ event: ev, occ: findOccurrence(el.dataset.fcId), x: r.right, y: r.top, pinned: true, keyboard: true, anchorEl: el });
    },
    onCommitMove: ({ ev, instanceDate, ...times }) =>
      changeOccurrence('Move', ev, instanceDate, { ...times, wasAllDay: ev.is_all_day, allDay: ev.is_all_day }),
  });

  // A drag moves one date. FullCalendar has already moved the pill; a cancel
  // or a failed write puts it back and records no undo.
  const handleEventDrop = useStableHandler(async (arg: EventDropArg) => {
    const ev = rowOf(arg.event);
    if (!ev || arg.event.extendedProps.isPrepBlock) { arg.revert(); return; }
    const instanceDate: string | undefined = arg.event.extendedProps.instanceDate;
    const change = changeFromFC(arg.oldEvent, arg.event);

    // Alt-drag copies the dragged date to the drop time as a one-off event.
    if ((arg.jsEvent as MouseEvent | undefined)?.altKey) {
      arg.revert();
      try {
        await runOps(planDuplicate({ event: ev, allDay: !!change.allDay }, change.newStart, change.newEnd), `Duplicate "${ev.title}"`);
      } catch {
        addNotification({ type: 'error', title: 'Duplicate failed', message: 'Could not copy event.' });
      }
      return;
    }

    if (!(await changeOccurrence('Move', ev, instanceDate, change))) arg.revert();
  });

  // A drag or resize starts: any peek closes, and none opens until it ends.
  const startPointerDrag = () => {
    pointerDragRef.current = true;
    if (peekTimerRef.current) { clearTimeout(peekTimerRef.current); peekTimerRef.current = null; }
    setPeek(null);
  };

  // ---- Drag shader callbacks ----
  const handleEventDragStart = useStableHandler((arg: EventDragStartArg) => {
    startPointerDrag();
    // Dim the source occurrence so it reads as a "ghost at origin".
    const el = arg.el as HTMLElement | undefined;
    if (el) { el.classList.add('loom-drag-source'); dragSourceElRef.current = el; }
    const ev = rowOf(arg.event);
    if (!dragShaderEnabled || !ev) return;
    const start = arg.event.start ?? new Date();
    const end   = arg.event.end   ?? new Date(start.getTime() + 3_600_000);
    setDragging({ id: ev.id, fcId: arg.event.id, start, end });
  });

  const handleEventDragStop = useStableHandler((_arg: EventDragStartArg) => {
    pointerDragRef.current = false;
    dragSourceElRef.current?.classList.remove('loom-drag-source');
    dragSourceElRef.current = null;
    setDragging(null);
  });

  const handleEventAllow = useStableHandler((dropInfo: DateSpanApi): boolean => {
    if (dragShaderEnabled) {
      setDragging(prev => prev ? { ...prev, start: dropInfo.start, end: dropInfo.end } : null);
    }
    return true;
  });

  const handleResizeStart = useStableHandler((arg: EventResizeStartArg) => {
    startPointerDrag();
    const ev = rowOf(arg.event);
    if (!dragShaderEnabled || !ev) return;
    const start = arg.event.start ?? new Date();
    const end   = arg.event.end   ?? new Date(start.getTime() + 3_600_000);
    setDragging({ id: ev.id, fcId: arg.event.id, start, end });
  });

  const handleResizeStop = useStableHandler((_arg: EventResizeStartArg) => {
    pointerDragRef.current = false;
    setDragging(null);
  });

  const handleEventResize = useStableHandler(async (arg: EventResizeDoneArg) => {
    const ev = rowOf(arg.event);
    if (!ev || arg.event.extendedProps.isPrepBlock) { arg.revert(); return; }
    const instanceDate: string | undefined = arg.event.extendedProps.instanceDate;
    const change = changeFromFC(arg.oldEvent, arg.event);
    if (!(await changeOccurrence('Resize', ev, instanceDate, change))) arg.revert();
  });

  // Hover-grace helpers: don't drop a passive peek the instant the cursor
  // leaves the pill — give ~500ms so the user can move onto the card.
  const cancelPeekHide = useCallback(() => {
    if (peekHideTimerRef.current) { clearTimeout(peekHideTimerRef.current); peekHideTimerRef.current = null; }
  }, []);
  const schedulePeekHide = useCallback(() => {
    cancelPeekHide();
    peekHideTimerRef.current = setTimeout(() => {
      setPeek(prev => (prev && prev.pinned ? prev : null));
    }, 500);
  }, [cancelPeekHide]);

  const closePeek = useCallback(() => {
    cancelPeekHide();
    if (peekTimerRef.current) { clearTimeout(peekTimerRef.current); peekTimerRef.current = null; }
    setPeek(prev => {
      // Return focus to the originating pill on an explicit close (Esc / Close).
      const el = prev?.anchorEl;
      if (el && document.contains(el)) { el.setAttribute('tabindex', '-1'); el.focus(); }
      return null;
    });
  }, [cancelPeekHide]);

  const handleEventClick = useStableHandler((arg: EventClickArg) => {
    const ev = rowOf(arg.event);
    if (!ev) return;
    const fcId = arg.event.id;
    const now = Date.now();
    const el = arg.el as HTMLElement;
    const rect = el.getBoundingClientRect();

    // Double-click (same occurrence within 350ms) opens the editor. Single click
    // selects immediately — no artificial delay.
    if (lastClickedIdRef.current === fcId && now - lastClickTimeRef.current < 350) {
      lastClickedIdRef.current = null;
      lastClickTimeRef.current = 0;
      cancelPeekHide();
      setPeek(null);
      const instanceDate: string | undefined = arg.event.extendedProps.instanceDate;
      openEventEditor(ev, undefined, instanceDate);
      return;
    }

    lastClickedIdRef.current = fcId;
    lastClickTimeRef.current = now;
    setQuickCreate(null);
    const isModifier = arg.jsEvent.shiftKey || arg.jsEvent.metaKey || arg.jsEvent.ctrlKey;
    setSelectedEventIds(prev => nextSelection(prev, fcId, isModifier));

    // A plain single click pins an interactive peek to the clicked event;
    // clicking the same pinned event again (a de-select) closes it. Modifier
    // clicks are multi-select and carry no single-event peek.
    cancelPeekHide();
    if (isModifier) {
      setPeek(null);
    } else {
      const occ = findOccurrence(fcId);
      setPeek(prev =>
        prev && prev.pinned && prev.event.id === ev.id && prev.occ?.id === occ?.id
          ? null
          : { event: ev, occ, x: rect.right, y: rect.top, pinned: true, keyboard: false, anchorEl: el });
    }
  });

  const handleMouseEnter = useStableHandler((arg: EventHoveringArg) => {
    const ev = rowOf(arg.event);
    if (!ev || peekHeldBack() || window.matchMedia('(hover: none)').matches) return;
    cancelPeekHide();
    // A pinned peek is a deliberate focus — don't let a stray hover replace it.
    let pinnedOpen = false;
    setPeek(prev => { pinnedOpen = !!(prev && prev.pinned); return prev; });
    if (pinnedOpen) return;
    if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
    peekTimerRef.current = setTimeout(() => {
      if (peekHeldBack()) return;
      const occ = findOccurrence(arg.event.id);
      const rect = (arg.el as HTMLElement).getBoundingClientRect();
      setPeek(prev => (prev && prev.pinned)
        ? prev
        : { event: ev, occ, x: rect.right, y: rect.top, pinned: false, keyboard: false, anchorEl: arg.el as HTMLElement });
    }, 300);
  });

  const handleMouseLeave = useStableHandler(() => {
    if (peekTimerRef.current) { clearTimeout(peekTimerRef.current); peekTimerRef.current = null; }
    schedulePeekHide();
  });

  // ---- Pinned-peek actions ----
  // Each acts on the date the peek opened on, with the peek's fresher row.

  const handlePeekEdit = useCallback((ev: Event, occ: Occurrence | null) => {
    closePeek();
    openEventEditor(ev, undefined, occ?.instanceDate);
  }, [closePeek, openEventEditor]);

  // Duplicate copies the date as a one-off event at the same time.
  const handlePeekDuplicate = useCallback(async (ev: Event, occ: Occurrence | null) => {
    closePeek();
    const o = occurrenceWithRow(ev, occ);
    try {
      await runOps(planDuplicate(o, o.start, o.end), `Duplicate "${ev.title}"`);
      addNotification(buildMutationToast({ verb: 'Duplicated', object: ev.title, undo: undoLast }));
    } catch {
      addNotification({ type: 'error', title: 'Duplicate failed', message: 'Could not copy event.' });
    }
  }, [closePeek, runOps, undoLast, addNotification]);

  // Delete of a date of a series asks: only this date, or every date.
  const handlePeekDelete = useCallback(async (ev: Event, occ: Occurrence | null) => {
    const o = occurrenceWithRow(ev, occ);
    const question = deletePrompt([o]);
    const scope: RecurrenceScope | null = question.kind === 'scope'
      ? await askScope(question.ask)
      : (await confirm({ title: question.title, description: question.description, destructive: true, confirmLabel: 'Delete' })) ? 'one' : null;
    if (!scope) return;
    closePeek();
    try {
      await runOps(planDelete([o], scope), `Delete "${ev.title}"`);
      // The toast is a pointer into the undo stack: its Undo button pops the
      // top entry (the delete we just pushed).
      addNotification(buildMutationToast({ verb: 'Deleted', object: ev.title, undo: undoLast }));
    } catch {
      addNotification({ type: 'error', title: 'Delete failed', message: 'Could not delete event.' });
    }
  }, [askScope, closePeek, runOps, undoLast, addNotification]);

  const handlePeekClockToggle = useCallback(async (ev: Event) => {
    const isIn = !!ev.actual_start && !ev.actual_end;
    try {
      const updated = await clockEvent(ev.id, isIn ? 'out' : 'in');
      setPeek(prev => (prev && prev.event.id === ev.id ? { ...prev, event: updated } : prev));
      addNotification({ type: 'success', title: isIn ? 'Clocked out' : 'Clocked in', message: ev.title, autoRemoveMs: 2500 });
      await loadAll();
    } catch {
      addNotification({ type: 'error', title: isIn ? 'Clock out failed' : 'Clock in failed', message: 'Could not update tracking.' });
    }
  }, [loadAll, addNotification]);

  const handlePeekChecklistToggle = useCallback(async (ev: Event, index: number) => {
    const items = parseChecklist(ev.checklist);
    if (index < 0 || index >= items.length) return;
    const next = items.map((it, i) => i === index ? { ...it, done: !it.done } : it);
    const nextJson = JSON.stringify(next.map(({ text, done, isReading }) => isReading ? { text, done, isReading } : { text, done }));
    const updated: Event = { ...ev, checklist: nextJson };
    // Optimistically reflect the toggle in the open peek.
    setPeek(prev => (prev && prev.event.id === ev.id ? { ...prev, event: updated } : prev));
    try {
      // The backend PUT binds to EventBase (title/start/end/calendar_id all
      // required), so a partial `{ checklist }` body 422s. Send the full event.
      await updateEvent(ev.id, updated);
      await loadAll();
    } catch {
      setPeek(prev => (prev && prev.event.id === ev.id ? { ...prev, event: ev } : prev));
      addNotification({ type: 'error', title: 'Update failed', message: 'Could not save the checklist.' });
    }
  }, [loadAll, addNotification]);

  // A drag (or click) on the empty grid opens the quick-create popover
  // anchored to the selection rect, rather than jumping straight to the full
  // editor. The DragShader selection tint clears here; the popover renders
  // over the (persisted) selection mirror.
  const handleSelect = useStableHandler((arg: DateSelectArg) => {
    setSelectRange(null);

    // Anchor to the union of the selection-highlight cells; fall back to the
    // pointer position when the highlight isn't in the DOM.
    let anchor: QuickCreateAnchor | null = null;
    const els = document.querySelectorAll('.fc-highlight');
    if (els.length) {
      let top = Infinity, left = Infinity, bottom = -Infinity, right = -Infinity;
      els.forEach(el => {
        const r = el.getBoundingClientRect();
        top = Math.min(top, r.top); left = Math.min(left, r.left);
        bottom = Math.max(bottom, r.bottom); right = Math.max(right, r.right);
      });
      anchor = { top, left, bottom, right };
    } else if (arg.jsEvent) {
      const x = (arg.jsEvent as MouseEvent).clientX;
      const y = (arg.jsEvent as MouseEvent).clientY;
      anchor = { top: y, left: x, bottom: y, right: x };
    }
    if (!anchor) { calRef.current?.getApi().unselect(); return; }

    setSelectedEventIds(new Set());
    setPeek(null);
    setQuickCreate({ start: arg.start, end: arg.end, allDay: arg.allDay, anchor });
  });

  const discardQuickCreate = useCallback(() => {
    setQuickCreate(null);
    calRef.current?.getApi().unselect();
  }, []);

  const buildQuickPayload = useCallback((title: string, calendarId: number, start: Date, end: Date, allDay: boolean): EventCreate => {
    const dateStr = localDay(start);
    return {
      title,
      start_time: allDay ? `${dateStr}T00:00:00` : start.toISOString(),
      end_time:   allDay ? `${dateStr}T23:59:00` : end.toISOString(),
      calendar_id: calendarId,
      is_recurring: false, recurrence_days: '', recurrence_end: '',
      description: '', unique_description: '', reminder_minutes: 0,
      external_uid: '', timezone: 'local', is_all_day: allDay,
      skipped_dates: '', per_day_times: '', checklist: '',
    };
  }, []);

  const handleQuickCreateSubmit = useCallback(async (title: string, calendarId: number, end: Date) => {
    if (!quickCreate) return;
    localStorage.setItem('loom_last_timeline', String(calendarId));
    const payload = buildQuickPayload(title, calendarId, quickCreate.start, end, quickCreate.allDay);
    try {
      // Through runOps so redo re-creates the event (it used to do nothing).
      // The card stays open until the write lands, so a failure keeps the title.
      await runOps([{ kind: 'create', payload }], `Create "${title}"`);
      setQuickCreate(null);
      calRef.current?.getApi().unselect();
    } catch (err) {
      addNotification({ type: 'error', title: 'Could not create event', message: serviceError(`"${title}" was not saved.`, err) });
    }
  }, [quickCreate, buildQuickPayload, runOps, addNotification]);

  const handleQuickCreateMore = useCallback((title: string, calendarId: number, end: Date) => {
    if (!quickCreate) return;
    localStorage.setItem('loom_last_timeline', String(calendarId));
    const start = quickCreate.start;
    setQuickCreate(null);
    calRef.current?.getApi().unselect();
    openEventEditor(null, undefined, undefined, start.toISOString(), end.toISOString(), {
      title: title || undefined,
      calendarId,
    });
  }, [quickCreate, openEventEditor]);

  // FullCalendar fires selectAllow on every drag-tick; we use it to track the
  // current selection range so DragShader can tint conflicts.
  // Always returning true keeps the drag enabled.
  const handleSelectAllow = useStableHandler((arg: { start: Date; end: Date }) => {
    setSelectRange({ start: arg.start, end: arg.end });
    return true;
  });

  // An event without a row keeps FullCalendar's own plain block.
  const eventContent = useCallback((info: EventContentArg) => {
    const ev = rowOf(info.event);
    return ev ? <EventPill info={info} ev={ev} timelines={timelines} /> : true;
  }, [timelines]);

  const dayHeaderContent = useCallback((arg: DayHeaderContentArg) => (
    <DayHeader viewType={arg.view.type} dow={arg.dow} date={arg.date} isToday={arg.isToday} text={arg.text} textId={arg.textId} />
  ), []);

  // A new selection redraws the class names; a drag never changes the selection.
  const eventClassNames = useCallback((arg: EventContentArg) => {
    if (!rowOf(arg.event)) return [];
    const classes: string[] = [];
    if (selectedEventIds.has(arg.event.id)) classes.push('loom-event-selected');
    // Dim occurrences whose end is in the past (per-occurrence — uses the
    // FC event's own end, so a single recurring row dims only its
    // elapsed instances).
    if (dimPast && arg.event.end && arg.event.end.getTime() < Date.now()) {
      classes.push('loom-event-past');
    }
    return classes;
  }, [selectedEventIds, dimPast]);

  // Event ARIA and roving-nav registration. ARIA goes on FC's outer element
  // (info.el), never inside the pill. A drag mirror shares the dragged
  // event's id; registering it would replace the real pill, and its unmount
  // at drag end would drop the event from keyboard navigation.
  const handleEventDidMount = useStableHandler((info: EventMountArg) => {
    const ev = rowOf(info.event);
    if (!ev || info.isMirror) return;
    info.el.setAttribute('aria-label', eventLabel(info.event, ev));
    info.el.setAttribute('role', 'button');
    info.el.setAttribute('tabindex', '-1');
    // Decorative chips inside the pill are already covered by aria-label.
    info.el
      .querySelectorAll('[class*="pillTime"],[class*="pillChips"]')
      .forEach(n => n.setAttribute('aria-hidden', 'true'));
    info.el.dataset.fcId = info.event.id;
    if (!info.event.extendedProps.isPrepBlock) registerEl(info.event.id, info.el);
  });

  const handleEventWillUnmount = useStableHandler((info: EventMountArg) => {
    if (rowOf(info.event) && !info.isMirror) unregisterEl(info.event.id);
  });

  // FullCalendar keeps an event's element through an in-place move and a
  // reload, and mounts it once, so every change to its events relabels them.
  const handleEventsSet = useStableHandler((fcEvents: EventApi[]) => {
    const byId = new Map(fcEvents.map(e => [e.id, e]));
    mainRef.current?.querySelectorAll<HTMLElement>('[data-fc-id]').forEach(el => {
      const event = byId.get(el.dataset.fcId!);
      const ev = event && rowOf(event);
      if (ev) el.setAttribute('aria-label', eventLabel(event, ev));
    });
  });

  const handleDatesSet = useStableHandler((info: DatesSetArg) => {
    nav.setDateLabel(info.view.title);
    setQuickCreate(null);
    setMiniAnchor(info.view.currentStart);
    setMiniSelected(info.view.calendar.getDate());
    setMiniRange({ start: info.start, end: info.end });
    setYearOverride(null);
  });

  // ---- Bulk delete (SelectionBar / Delete key) ----
  // Acts on the selected dates: a one-off goes, a date of a series is skipped.
  // A single date of a series asks whether to delete every date instead.
  const bulkDelete = useCallback(async () => {
    const sel = selectedOccurrences;
    if (sel.length === 0) return;
    const question = deletePrompt(sel);
    const scope: RecurrenceScope | null = question.kind === 'scope'
      ? await askScope(question.ask)
      : (await confirm({ title: question.title, description: question.description, destructive: true, confirmLabel: 'Delete' })) ? 'one' : null;
    if (!scope) return;
    const object = sel.length === 1 ? sel[0]!.event.title : `${sel.length} events`;
    try {
      await runOps(planDelete(sel, scope), `Delete ${object}`);
      setSelectedEventIds(new Set());
      setPeek(null);
      addNotification(buildMutationToast({ verb: 'Deleted', object, undo: undoLast }));
    } catch {
      addNotification({ type: 'error', title: 'Delete failed', message: 'Could not delete the selection.' });
    }
  }, [selectedOccurrences, askScope, runOps, undoLast, addNotification]);

  // ---- Snooze: pushes the selected dates N days later. Triggered via the
  // `loom-snooze-selected` window event from the shell's keyboard shortcuts.
  // A date of a series moves on its own; the rest of the series stays.
  const snoozeSelected = useCallback(async (days: number) => {
    const sel = selectedOccurrences;
    if (sel.length === 0) {
      addNotification({ type: 'info', title: 'Nothing selected', message: 'Click an event first to snooze it.', autoRemoveMs: 2500 });
      return;
    }
    try {
      await runOps(planSnooze(sel, days), `Snooze ${sel.length} event(s) ${days > 0 ? `+${days}d` : `${days}d`}`);
    } catch {
      addNotification({ type: 'error', title: 'Snooze failed', message: 'Could not update events.' });
    }
  }, [selectedOccurrences, runOps, addNotification]);

  useEffect(() => {
    const handler = (e: globalThis.Event) => {
      const detail = (e as CustomEvent<{ days: number }>).detail;
      if (detail) void snoozeSelected(detail.days);
    };
    window.addEventListener('loom-snooze-selected', handler as EventListener);
    return () => window.removeEventListener('loom-snooze-selected', handler as EventListener);
  }, [snoozeSelected]);

  // Pattern-based suggestion: bucket the trailing 8 weeks by (weekday, 2h slot).
  // If a recurring slot has ≥5 occurrences and the matching slot in the next 7
  // days is empty, suggest blocking it. One per session, gated by sessionStorage.
  useEffect(() => {
    if (events.length === 0) return;
    if (sessionStorage.getItem('loom_pattern_suggested') === '1') return;

    const now = new Date();
    const eightWeeksAgo = new Date(now.getTime() - 8 * 7 * 86_400_000);
    const buckets = new Map<string, { count: number; weekday: number; bin: number; sample: string }>();

    // Every date of a series counts, so a slot a recurring event already fills is never suggested.
    for (const { start: d, event: ev } of allOccurrences) {
      if (d < eightWeeksAgo || d > now) continue;
      const wd  = d.getDay();
      const bin = Math.floor(d.getHours() / 2) * 2;
      const key = `${wd}:${bin}`;
      const existing = buckets.get(key);
      if (existing) existing.count++;
      else buckets.set(key, { count: 1, weekday: wd, bin, sample: ev.title });
    }

    // Find the next 7 days' usage — skip if a slot is already filled
    const upcoming = new Set<string>();
    const sevenDaysOut = new Date(now.getTime() + 7 * 86_400_000);
    for (const { start: d } of allOccurrences) {
      if (d < now || d > sevenDaysOut) continue;
      upcoming.add(`${d.getDay()}:${Math.floor(d.getHours() / 2) * 2}`);
    }

    // Score: prefer most-used unfilled slot
    const candidates = [...buckets.values()]
      .filter(b => b.count >= 5 && !upcoming.has(`${b.weekday}:${b.bin}`))
      .sort((a, b) => b.count - a.count);
    if (candidates.length === 0) return;

    const top = candidates[0];
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const startStr = `${pad2(top.bin)}:00`;
    const endStr   = `${pad2(top.bin + 2)}:00`;
    const dayName  = dayNames[top.weekday];

    sessionStorage.setItem('loom_pattern_suggested', '1');

    // Find next occurrence of that weekday at that hour
    const nextDate = new Date(now);
    const daysUntil = (top.weekday - now.getDay() + 7) % 7 || 7;
    nextDate.setDate(now.getDate() + daysUntil);
    nextDate.setHours(top.bin, 0, 0, 0);
    const nextEnd = new Date(nextDate.getTime() + 2 * 3_600_000);

    addNotification({
      type: 'info',
      title: `${dayName} ${startStr}–${endStr} is normally busy`,
      message: `You usually have something here (${top.count}× in last 8 weeks). Block it this week?`,
      actionable: true,
      actionLabel: 'Block it',
      actionFn: () => openEventEditor(null, undefined, undefined, nextDate.toISOString(), nextEnd.toISOString()),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events.length]);

  // ---- Timeline actions ----
  const handleNewTimeline = useCallback(() => {
    openTimelineEditor();
  }, [openTimelineEditor]);

  const handleEditTimeline = useCallback((id: number) => {
    openTimelineEditor(id);
  }, [openTimelineEditor]);

  const handleRenameTimeline = useCallback(async (id: number, name: string) => {
    const prev = timelines.find(t => t.id === id)?.name ?? '';
    try {
      await updateCalendar(id, { name });
      pushUndo({
        label: `Rename timeline to "${name}"`,
        undo: async () => { await updateCalendar(id, { name: prev }); await loadAll(); },
        redo: async () => { await updateCalendar(id, { name }); await loadAll(); },
      });
      await loadAll();
    } catch {
      addNotification({ type: 'error', title: 'Rename failed', message: `Could not rename "${prev}".` });
    }
  }, [timelines, pushUndo, loadAll, addNotification]);

  // Deleting a timeline cascades to its events on the backend, so the undo
  // snapshot carries both: re-create the timeline, then re-point every event
  // at the new id.
  const handleDeleteTimeline = useCallback(async (id: number) => {
    const tl = timelines.find(t => t.id === id);
    if (!tl) return;
    const affected = events.filter(e => e.calendar_id === id);
    const ok = await confirm({
      title: `Delete "${tl.name}"?`,
      description: affected.length > 0
        ? `This also deletes ${affected.length} event${affected.length === 1 ? '' : 's'} on this timeline. You can undo from the toast.`
        : 'You can undo from the toast.',
      destructive: true,
      confirmLabel: 'Delete',
    });
    if (!ok) return;

    const snapshot: CalendarCreate = {
      name: tl.name, description: tl.description, color: tl.color,
      is_course: tl.is_course, course_code: tl.course_code, term_start: tl.term_start, term_end: tl.term_end,
    };
    let currentId = id;
    try {
      await deleteCalendar(id);
      pushUndo({
        label: `Delete timeline "${tl.name}"`,
        undo: async () => {
          const created = await createCalendar(snapshot);
          currentId = created.id;
          for (const ev of affected) {
            const { id: _evId, ...payload } = ev;
            await createEvent({ ...payload, calendar_id: created.id });
          }
          await loadAll();
        },
        redo: async () => { await deleteCalendar(currentId); await loadAll(); },
      });
      setHiddenTimelineIds(prev => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev); next.delete(id); return next;
      });
      addNotification(buildMutationToast({ verb: 'Deleted', object: tl.name, undo: undoLast }));
      await loadAll();
    } catch {
      addNotification({ type: 'error', title: 'Delete failed', message: `Could not delete "${tl.name}".` });
    }
  }, [timelines, events, pushUndo, undoLast, loadAll, addNotification]);

  const exportICS = useCallback(async (ids: number[], label: string) => {
    if (ids.length === 0) {
      addNotification({ type: 'info', title: 'Nothing to export', message: 'Create a timeline first.', autoRemoveMs: 3000 });
      return;
    }
    try {
      const blob = await exportTimelinesICS(ids);
      downloadBlob(blob, `${slugify(label)}.ics`);
      addNotification({ type: 'success', title: 'Exported .ics', message: label, autoRemoveMs: 3000 });
    } catch {
      addNotification({ type: 'error', title: 'Export failed', message: 'Could not build the .ics file.' });
    }
  }, [addNotification]);

  const handleExportTimeline = useCallback((id: number) => {
    const tl = timelines.find(t => t.id === id);
    void exportICS([id], tl?.name ?? 'timeline');
  }, [timelines, exportICS]);

  // `loom-export-ics` (shell / command palette): export the given timeline, or
  // every timeline when no id is passed.
  useEffect(() => {
    const handler = (e: globalThis.Event) => {
      const detail = (e as CustomEvent<{ timelineId?: number }>).detail;
      if (detail?.timelineId != null) {
        const tl = timelines.find(t => t.id === detail.timelineId);
        void exportICS([detail.timelineId], tl?.name ?? 'timeline');
      } else {
        void exportICS(timelines.map(t => t.id), 'loom-timelines');
      }
    };
    window.addEventListener('loom-export-ics', handler as EventListener);
    return () => window.removeEventListener('loom-export-ics', handler as EventListener);
  }, [timelines, exportICS]);

  // Templates are quick-create accelerators: pre-fill the editor from the
  // template (title, duration → now-rounded-to-next-15, recurrence, timeline).
  const handleApplyTemplate = useCallback((t: EventTemplate) => {
    const ms = 15 * 60_000;
    const start = new Date(Math.ceil(Date.now() / ms) * ms);
    const end = new Date(start.getTime() + (t.duration_minutes || 60) * 60_000);
    openEventEditor(null, undefined, undefined, start.toISOString(), end.toISOString(), {
      title: t.title,
      calendarId: t.calendar_id || undefined,
      isRecurring: t.is_recurring,
      recurrenceDays: t.recurrence_days ?? undefined,
    });
  }, [openEventEditor]);

  const handleDeleteTemplate = useCallback(async (id: number) => {
    const t = templates.find(x => x.id === id);
    if (!t) return;
    const ok = await confirm({
      title: `Delete template "${t.name}"?`,
      description: 'Events created from it are not affected. You can undo from the toast.',
      destructive: true,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    const { id: _tid, ...snapshot } = t;
    let currentId = id;
    try {
      await deleteTemplate(id);
      pushUndo({
        label: `Delete template "${t.name}"`,
        undo: async () => { const created = await createTemplate(snapshot); currentId = created.id; await loadAll(); },
        redo: async () => { await deleteTemplate(currentId); await loadAll(); },
      });
      addNotification(buildMutationToast({ verb: 'Deleted', object: t.name, undo: undoLast }));
      await loadAll();
    } catch {
      addNotification({ type: 'error', title: 'Delete failed', message: `Could not delete "${t.name}".` });
    }
  }, [templates, pushUndo, undoLast, loadAll, addNotification]);

  // ---- Time block template handlers ----
  const handleNewTimeBlockTemplate = useCallback(() => {
    openTimeBlockTemplate();
  }, [openTimeBlockTemplate]);

  const handleSaveWeekAsTemplate = useCallback(() => {
    const api = calRef.current?.getApi();
    if (!api) return;
    // Each visible date in the week, so a weekly class lands in the template too.
    const week = templateWeek(api.view, api.getDate());
    openTimeBlockTemplate(weekTemplateBlocks(visibleOccurrences, week));
  }, [visibleOccurrences, openTimeBlockTemplate]);

  // Apply stamps the template onto the week currently shown in the calendar
  // (Monday of the week containing FC's current date), after a confirm.
  const handleApplyTimeBlockTemplate = useCallback(async (tplId: number) => {
    const tpl = timeBlockTemplates.find(t => t.id === tplId);
    if (!tpl) return;
    const base = calRef.current?.getApi()?.getDate() ?? new Date();
    const monday = new Date(base);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(base.getDate() - ((base.getDay() + 6) % 7));
    const weekMondayDate = localDay(monday);
    const weekLabel = monday.toLocaleDateString([], { month: 'short', day: 'numeric' });

    const ok = await confirm({
      title: `Apply "${tpl.name}"?`,
      description: `Adds its blocks to the week of ${weekLabel} — the week shown in the calendar. You can undo this.`,
      confirmLabel: 'Apply',
    });
    if (!ok) return;

    try {
      const { applied_count, events: newEvents } = await applyTimeBlockTemplate(tplId, weekMondayDate);
      const batch = undoableBatch(
        async () => (await applyTimeBlockTemplate(tplId, weekMondayDate)).events.map(e => e.id),
        newEvents.map(e => e.id),
      );
      pushUndo({
        label: `Apply time block template (${applied_count} block${applied_count !== 1 ? 's' : ''})`,
        undo: async () => { await batch.undo(); await loadAll(); },
        redo: async () => { await batch.redo(); await loadAll(); },
      });
      await loadAll();
      addNotification({ type: 'success', title: `${applied_count} block${applied_count !== 1 ? 's' : ''} added`, message: `Week of ${weekLabel}`, autoRemoveMs: 3000 });
    } catch {
      addNotification({ type: 'error', title: 'Apply failed', message: 'Could not stamp template onto week.', autoRemoveMs: 4000 });
    }
  }, [timeBlockTemplates, pushUndo, loadAll, addNotification]);

  const handleDeleteTimeBlockTemplate = useCallback(async (id: number) => {
    const tpl = timeBlockTemplates.find(t => t.id === id);
    if (!tpl) return;
    const ok = await confirm({
      title: `Delete template "${tpl.name}"?`,
      description: 'Blocks already on the calendar stay. You can undo from the toast.',
      destructive: true,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    let blocks: TimeBlockDef[] = [];
    try { blocks = JSON.parse(tpl.blocks_json) as TimeBlockDef[]; } catch { blocks = []; }
    let currentId = id;
    try {
      await deleteTimeBlockTemplate(id);
      pushUndo({
        label: `Delete time block template "${tpl.name}"`,
        undo: async () => {
          const created = await createTimeBlockTemplate(tpl.name, tpl.description, blocks);
          currentId = created.id;
          await loadAll();
        },
        redo: async () => { await deleteTimeBlockTemplate(currentId); await loadAll(); },
      });
      addNotification(buildMutationToast({ verb: 'Deleted', object: tpl.name, undo: undoLast }));
      await loadAll();
    } catch {
      addNotification({ type: 'error', title: 'Delete failed', message: `Could not delete "${tpl.name}".` });
    }
  }, [timeBlockTemplates, pushUndo, undoLast, loadAll, addNotification]);

  // ---- Keyboard shortcuts ----
  // The calendar's keys live in the single central registry (App/Shell +
  // keybindConfig). New-event / today / prev / next / search dispatch through
  // CalendarNavContext; delete arrives as a window event (like snooze) and
  // Escape-to-clear-selection sits at the BOTTOM of the shared escape stack so
  // it only fires once nothing more specific (modal, popover, palette) is open.
  const selectedIdsRef = useRef(selectedEventIds);
  useEffect(() => { selectedIdsRef.current = selectedEventIds; }, [selectedEventIds]);
  useEffect(() => pushEscapeHandler(() => {
    if (selectedIdsRef.current.size === 0) return false; // fall through
    setSelectedEventIds(new Set());
  }), []);

  useEffect(() => {
    const handler = () => void bulkDelete();
    window.addEventListener('loom-delete-selected', handler);
    return () => window.removeEventListener('loom-delete-selected', handler);
  }, [bulkDelete]);

  // Jump-to-date from the TopBar overlay navigates the live calendar while
  // preserving the current view.
  useEffect(() => {
    const handler = (e: globalThis.Event) => {
      const detail = (e as CustomEvent<{ date: string }>).detail;
      if (!detail?.date) return;
      const d = new Date(detail.date);
      if (isNaN(d.getTime())) return;
      setYearOverride(null);
      if (nav.view === 'Year') { pendingDateRef.current = d; nav.setView('Month'); return; }
      const api = calRef.current?.getApi();
      if (api) {
        api.gotoDate(d);
        nav.setDateLabel(api.view.title);
        setMiniAnchor(api.view.currentStart);
        setMiniSelected(d);
      }
    };
    window.addEventListener('loom-jump-date', handler as EventListener);
    return () => window.removeEventListener('loom-jump-date', handler as EventListener);
  }, [nav]);

  const filtersHidingEvents = hiddenTimelineIds.size > 0 || activeFilters.size > 0;
  const emptyCopy = emptyStateCopy(nav.view, filtersHidingEvents);
  const overlay = gridOverlay({ loaded, load: loadState, emptyDismissed, rangeHasEvents });
  const showEmpty = overlay === 'empty';
  const showLoadError = overlay === 'error';

  const quickCreateDefaultTimeline = (() => {
    const last = Number(localStorage.getItem('loom_last_timeline'));
    return timelines.some(t => t.id === last) ? last : (timelines[0]?.id ?? 0);
  })();

  return (
    <Page bare>
      <CalendarSidebar
        open={panelOpen}
        onToggle={togglePanel}
        syncBadge={syncBadge}
        loading={!loaded && loadState === 'loading'}
        timelines={timelines}
        templates={templates}
        timeBlockTemplates={timeBlockTemplates}
        timelinesError={loadErrors.timelines}
        templatesError={loadErrors.templates}
        occurrences={visibleOccurrences}
        hiddenTimelineIds={hiddenTimelineIds}
        activeFilters={activeFilters}
        eventCountByTimeline={eventCountByTimeline}
        filterCounts={filterCounts}
        onToggleTimeline={toggleTimeline}
        onToggleFilter={toggleFilter}
        onNewTimeline={handleNewTimeline}
        onEditTimeline={handleEditTimeline}
        onRenameTimeline={handleRenameTimeline}
        onDeleteTimeline={handleDeleteTimeline}
        onExportTimeline={handleExportTimeline}
        onApplyTemplate={handleApplyTemplate}
        onDeleteTemplate={handleDeleteTemplate}
        onNewTimeBlockTemplate={handleNewTimeBlockTemplate}
        onSaveWeekAsTemplate={handleSaveWeekAsTemplate}
        onManageTemplates={openTemplateManager}
        onApplyTimeBlockTemplate={handleApplyTimeBlockTemplate}
        onDeleteTimeBlockTemplate={handleDeleteTimeBlockTemplate}
        onFindFreeSlots={handleFindFreeSlots}
        onScheduleSlot={handleScheduleSlot}
        missedCount={missedItems.length}
        onOpenMissed={handleOpenMissed}
        onImportICS={openICSImport}
        onScanSyllabus={openSyllabus}
        onAvailability={openAvailability}
        miniAnchor={miniAnchor}
        miniSelected={miniSelected}
        miniRangeStart={miniRange?.start ?? null}
        miniRangeEnd={miniRange?.end ?? null}
        onMiniPick={handleMiniPick}
        onMiniPickDay={handleMiniPickDay}
      />

      <div ref={mainRef} className={styles.main}>
        {!panelOpen && (
          <IconButton
            className={styles.showPanelBtn}
            icon={Icons.chevronsRight}
            label="Show panel"
            variant="ghost"
            size="sm"
            onClick={togglePanel}
          />
        )}

        {nav.view === 'Year' && (
          <YearView
            occurrences={visibleOccurrences}
            timelines={timelines}
            year={yearCursor}
            onYearChange={setYearOverride}
            onDayClick={handleYearDayClick}
            onMonthClick={handleYearMonthClick}
            onOccurrenceClick={o => openEventEditor(o.event, undefined, o.instanceDate)}
          />
        )}

        <div className={[styles.gridWrap, nav.view === 'Year' ? styles.hidden : ''].join(' ')}>
          <FullCalendar
            ref={calRef}
            plugins={FC_PLUGINS}
            initialView="dayGridMonth"
            headerToolbar={false}
            events={fcEvents}
            eventContent={eventContent}
            dayHeaderContent={dayHeaderContent}
            eventTimeFormat={FC_SHORT_TIME}
            slotLabelFormat={FC_SHORT_TIME}
            editable
            droppable={true}
            eventDurationEditable={true}
            eventStartEditable={true}
            selectable
            selectMirror
            snapDuration="00:15:00"
            eventDragMinDistance={5}
            dragRevertDuration={200}
            slotEventOverlap={false}
            nowIndicator={true}
            dayMaxEvents={true}
            moreLinkClick="popover"
            defaultTimedEventDuration="00:30:00"
            height="100%"
            // closeHint labels the "+N more" popover's close button.
            buttonHints={FC_BUTTON_HINTS}
            viewHint="$0 view"
            navLinkHint="Go to $0"
            closeHint="Close"
            eventDidMount={handleEventDidMount}
            eventWillUnmount={handleEventWillUnmount}
            eventsSet={handleEventsSet}
            dayCellDidMount={labelDayCell}
            eventDrop={handleEventDrop}
            eventResize={handleEventResize}
            eventClick={handleEventClick}
            eventMouseEnter={handleMouseEnter}
            eventMouseLeave={handleMouseLeave}
            select={handleSelect}
            selectAllow={handleSelectAllow}
            eventDragStart={handleEventDragStart}
            eventDragStop={handleEventDragStop}
            eventAllow={handleEventAllow}
            eventResizeStart={handleResizeStart}
            eventResizeStop={handleResizeStop}
            datesSet={handleDatesSet}
            eventClassNames={eventClassNames}
          />

          {dragShaderEnabled && (
            <DragShader dragging={dragging} selectRange={selectRange} fcEvents={fcEvents} />
          )}
          <TodayLineFreshness view={nav.view} />

        </div>

        {showLoadError && (
          <div className={styles.emptyOverlay}>
            <div className={styles.emptyCard}>
              <EmptyState
                icon={Icons.warning}
                title="The calendar did not load"
                description={loadErrors.events ?? undefined}
                action={{ label: 'Retry', icon: Icons.refresh, onClick: retryLoad }}
              />
            </div>
          </div>
        )}

        {showEmpty && (
          <div className={styles.emptyOverlay}>
            <div className={styles.emptyCard}>
              <EmptyState
                icon={Icons.calendar}
                title={emptyCopy.title}
                description={emptyCopy.description}
                action={{ label: 'New event', icon: Icons.plus, kbd: 'N', onClick: () => openEventEditor(null) }}
                secondary={{ label: 'Dismiss', onClick: dismissEmpty }}
              />
            </div>
          </div>
        )}

        {peek && (
          <QuickPeek
            event={peek.event}
            occurrence={peek.occ}
            timelines={timelines}
            anchorX={peek.x}
            anchorY={peek.y}
            pinned={peek.pinned}
            keyboardOpen={peek.keyboard}
            onClose={closePeek}
            onEdit={ev => handlePeekEdit(ev, peek.occ)}
            onDuplicate={ev => void handlePeekDuplicate(ev, peek.occ)}
            onDelete={ev => void handlePeekDelete(ev, peek.occ)}
            onClockToggle={handlePeekClockToggle}
            onChecklistToggle={idx => void handlePeekChecklistToggle(peek.event, idx)}
            onHoverEnter={cancelPeekHide}
            onHoverLeave={schedulePeekHide}
          />
        )}

        {scopeDialog}

        {quickCreate && (
          <QuickCreatePopover
            start={quickCreate.start}
            end={quickCreate.end}
            allDay={quickCreate.allDay}
            anchor={quickCreate.anchor}
            timelines={timelines}
            templates={templates}
            defaultTimelineId={quickCreateDefaultTimeline}
            onSubmit={handleQuickCreateSubmit}
            onMoreOptions={handleQuickCreateMore}
            onDiscard={discardQuickCreate}
            onNewTimeline={() => { discardQuickCreate(); handleNewTimeline(); }}
          />
        )}

        {/* Bottom-center dock: warnings stack, then the selection bar. */}
        <div className={styles.dock}>
          <WarningStack>
            {examClusterWarning && !isClusterDismissed(getClusterEventIds(examClusterWarning)) && (
              <ExamClusterBanner
                warning={examClusterWarning}
                onDismiss={() => {
                  markClusterDismissed(getClusterEventIds(examClusterWarning));
                  setExamClusterWarning(null);
                }}
              />
            )}
            {wellness && (
              <WellnessToast date={wellness.date} message={wellness.message} onDismiss={() => setWellness(null)} />
            )}
            {activeTakeaway && (
              <TakeawayToast
                key={`${activeTakeaway.event.id}:${activeTakeaway.occurrenceDate}`}
                event={activeTakeaway.event}
                occurrenceDate={activeTakeaway.occurrenceDate}
                onClose={() => setActiveTakeaway(null)}
              />
            )}
            {radar
              .filter(w => radarDismissed[w.assignment_id] !== w.due_date)
              .map(w => (
                <ProcrastinationToast
                  key={w.assignment_id}
                  warning={w}
                  onDismiss={() => {
                    dismissRadar(w.assignment_id, w.due_date);
                    setRadarDismissed(prev => ({ ...prev, [w.assignment_id]: w.due_date }));
                  }}
                />
              ))}
          </WarningStack>
          <SelectionBar
            count={selectedOccurrences.length}
            onDelete={() => void bulkDelete()}
            onSnoozeDay={() => void snoozeSelected(1)}
            onSnoozeWeek={() => void snoozeSelected(7)}
            onClear={() => setSelectedEventIds(new Set())}
          />
        </div>
      </div>
    </Page>
  );
}
