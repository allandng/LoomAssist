import { useState, useEffect, useCallback, useRef, useId, type ReactNode } from 'react';
import styles from './EventEditorModal.module.css';
import { ModalShell, ModalFooter, ModalNotice } from './ModalShell';
import { modLabel } from '../../lib/platform';
import { toNaiveLocalISO, formatShortDate } from '../../lib/time';
import { SourceBadge } from '../shared/SourceBadge';
import { MentionTextarea } from '../shared/MentionTextarea';
import { SuggestionChip } from '../shared/SuggestionChip';
import {
  Button, IconButton, Field, Input, Select, Switch, Checkbox, Badge, Menu, Segmented, TLDot, Icon, Icons,
  confirm as confirmDialog, prompt as promptDialog, type MenuEntry,
} from '../ui';
import { useModal, type EventEditorPrefill } from '../../contexts/ModalContext';
import { useUndo, type UndoEntry } from '../../contexts/UndoContext';
import { useNotifications } from '../../store/notifications';
import {
  createEvent, updateEvent, deleteEvent,
  createTemplate, createTask, listTasks, deleteTask,
  parseDateTime, clockEvent, resolveConflict, listCourses,
  cascadeDependents, listEvents, checkConflicts, skipEventDate, unskipEventDate,
  listAssignments, createAssignment, updateAssignment, deleteAssignment,
} from '../../api';
import type { Event, Calendar, ChecklistItem, ConflictSuggestion, Course } from '../../types';
import { parseChecklist, parsePerDayTimes } from '../../lib/eventUtils';
import { isExamLike, stripExamWord } from '../../lib/eventClassification';
import { checkSleepWindow } from '../../lib/sleepWindow';
import { getMissedButtonState } from '../../lib/missedEvents';

export type { EventEditorPrefill };

/* ── Helpers ─────────────────────────────────────────────────────────────── */

function formatDT(dtLocal: string): string {
  if (!dtLocal) return '';
  const d = new Date(dtLocal);
  return isNaN(d.getTime()) ? dtLocal
    : d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** ISO datetime or Date → datetime-local input value ("YYYY-MM-DDTHH:mm"). */
function toLocalDT(v: string | Date): string {
  const d = new Date(v);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toLocalDate(iso: string): string {
  return iso ? iso.split('T')[0] : '';
}

/** "Mon, Dec 7" for a YYYY-MM-DD date, read as a local day. */
function shortDate(day: string): string {
  return formatShortDate(new Date(`${day}T00:00`));
}

type Range = { start: string; end: string };

/** The form values for an event row as stored. */
function seriesRange(ev: Event): Range {
  return ev.is_all_day
    ? { start: toLocalDate(ev.start_time), end: toLocalDate(ev.end_time) }
    : { start: toLocalDT(ev.start_time), end: toLocalDT(ev.end_time) };
}

/** The form values for one occurrence of a series, matching lib/eventUtils toFCEvents. */
function occurrenceRange(ev: Event, day: string): Range {
  if (ev.is_all_day) return { start: day, end: day };
  const midnight = new Date(`${day}T00:00`);
  const perDay = parsePerDayTimes(ev.per_day_times)[midnight.getDay()];
  if (perDay) return { start: `${day}T${perDay.start}`, end: `${day}T${perDay.end}` };
  const s = new Date(ev.start_time);
  const start = new Date(midnight);
  start.setHours(s.getHours(), s.getMinutes(), 0, 0);
  const end = new Date(start.getTime() + (new Date(ev.end_time).getTime() - s.getTime()));
  return { start: toLocalDT(start), end: toLocalDT(end) };
}

const QUARTER_HOUR_MS = 15 * 60_000;

/** Now, rounded up to the next quarter hour: where a new event starts by default.
 *  Epoch rounding is local rounding too, since every UTC offset is a multiple of 15 minutes. */
function nextQuarterHour(): Date {
  return new Date(Math.ceil(Date.now() / QUARTER_HOUR_MS) * QUARTER_HOUR_MS);
}

type Scope = 'series' | 'occurrence';

type DayTimes = Record<number, { start: string; end: string }>;

/** Stored per-day times as `{dow: {start, end}}`; tolerates the legacy `[start, end]` value. */
function readPerDay(raw: string | null | undefined): DayTimes {
  const parsed: unknown = parsePerDayTimes(raw ?? '');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: DayTimes = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    const dow = Number(k);
    if (!Number.isInteger(dow) || dow < 0 || dow > 6) continue;
    if (Array.isArray(v) && typeof v[0] === 'string' && typeof v[1] === 'string') out[dow] = { start: v[0], end: v[1] };
    else if (v && typeof v === 'object' && 'start' in v && 'end' in v) {
      const t = v as { start: unknown; end: unknown };
      if (typeof t.start === 'string' && typeof t.end === 'string') out[dow] = { start: t.start, end: t.end };
    }
  }
  return out;
}

/** True when a repeating day's own time ends at or before it starts. */
function hasInvalidDay(days: number[], perDay: DayTimes, start: string, end: string): boolean {
  return days.some(d => { const t = perDay[d] ?? { start, end }; return t.end <= t.start; });
}

/** A buffer in minutes is never negative; a negative entry counts as none. */
function nonNegativeMinutes(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

/** Minutes as the service stores them: null for none. */
function minutesOrNull(n: number): number | null {
  return nonNegativeMinutes(n) || null;
}

/** A checklist as saved: rows trimmed, blank rows dropped. */
function cleanChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return items.map(i => ({ ...i, text: i.text.trim() })).filter(i => i.text);
}

/** The first date a weekly repeat falls on: the start day or the next ticked weekday within a week. */
function firstRepeatDay(startDay: string, days: number[]): string {
  const d = new Date(`${startDay}T00:00`);
  for (let i = 0; i < 7 && !days.includes(d.getDay()); i++) d.setDate(d.getDate() + 1);
  return toLocalDT(d).slice(0, 10);
}

function formatDuration(ms: number): string {
  if (!isFinite(ms) || ms <= 0) return '';
  const mins = Math.round(ms / 60_000);
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

const REMINDER_OPTIONS = [
  { label: 'None', value: 0 },
  { label: '5 min before', value: 5 },
  { label: '10 min before', value: 10 },
  { label: '15 min before', value: 15 },
  { label: '30 min before', value: 30 },
  { label: '1 hour before', value: 60 },
  { label: '2 hours before', value: 120 },
  { label: '1 day before', value: 1440 },
];

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* ── Natural-language time helper (Ollama-backed) ────────────────────────── */

function NLTimeInput({ onResolved }: { onResolved: (localDT: string) => void }) {
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Remember the last string we actually sent to the parser so an unchanged
  // value (e.g. edited then reverted) doesn't re-fire the LLM.
  const lastParsedRef = useRef<string>('');

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  const handleChange = useCallback((raw: string) => {
    setText(raw);
    setPreview(null);
    setError(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (!raw.trim()) return;
    timerRef.current = setTimeout(async () => {
      const native = new Date(raw);
      if (!isNaN(native.getTime()) && native.getFullYear() > 2000) {
        const local = toLocalDT(native.toISOString());
        onResolved(local);
        setPreview(formatDT(local));
        return;
      }
      if (raw === lastParsedRef.current) return;
      lastParsedRef.current = raw;
      setParsing(true);
      try {
        const res = await parseDateTime(raw);
        onResolved(res.iso.slice(0, 16));
        setPreview(res.display);
      } catch {
        setError(true);
      } finally {
        setParsing(false);
      }
    }, 600);
  }, [onResolved]);

  return (
    <div className={styles.nl}>
      <Input
        size="sm"
        icon={Icons.sparkles}
        value={text}
        onChange={e => handleChange(e.target.value)}
        placeholder='Type a time, e.g. "next fri 2pm"'
        aria-label="Set the start time in plain language"
        invalid={error}
      />
      {(parsing || preview || error) && (
        <div className={[styles.nlPreview, error ? styles.nlError : ''].join(' ')} aria-live="polite">
          {parsing ? <><Icon d={Icons.loader} size={11} className={styles.spin} /> Parsing…</>
            : error ? <><Icon d={Icons.alertCircle} size={11} /> Couldn’t read that time</>
            : <><Icon d={Icons.check} size={11} strokeWidth={2.5} /> Start set to {preview}</>}
        </div>
      )}
    </div>
  );
}

/* ── Icon-led row ────────────────────────────────────────────────────────── */

function Row({ icon, active, label, children }: { icon: ReactNode; active?: boolean; label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <span className={[styles.rowIcon, active ? styles.rowIconActive : ''].join(' ')} title={label} aria-hidden="true">
        <Icon d={icon} size={15} />
      </span>
      <div className={styles.rowBody}>{children}</div>
    </div>
  );
}

/* ── Props ───────────────────────────────────────────────────────────────── */

interface EventEditorModalProps {
  event?: Event | null;
  date?: string;         // pre-fill date (YYYY-MM-DD)
  instanceDate?: string; // for recurring occurrences
  startISO?: string;     // pre-fill exact start (ISO datetime, from smart scheduler)
  endISO?: string;       // pre-fill exact end
  prefill?: EventEditorPrefill; // pre-fill fields for a new event (quick-create / template)
  timelines: Calendar[];
  /** App-wide reload after any write. */
  onSaved: () => void;
  /** The opener's callback, given the saved event after a create or update. */
  onEventSaved?: (event: Event) => void;
}

export function EventEditorModal({ event, date, instanceDate, startISO, endISO, prefill, timelines, onSaved, onEventSaved }: EventEditorModalProps) {
  const { close, openStudyBlock } = useModal();
  const { push } = useUndo();
  const { addNotification } = useNotifications();

  // Every step the editor pushes writes to the service on undo and redo, so
  // the calendar reloads after each to show the rows as they now are.
  const pushUndo = useCallback((entry: UndoEntry) => push({
    label: entry.label,
    undo: async () => { await entry.undo(); onSaved(); },
    redo: async () => { await entry.redo(); onSaved(); },
  }), [push, onSaved]);
  const ids = useId();

  const isEdit = !!event;
  const isLocked = event?.title === 'Meeting (availability booking)';

  // Opened from one date of a repeating event. "All events" edits the series
  // row and keeps its own start date; "This event" saves a one-off copy for
  // that date and skips the date in the series. The occurrence date is never
  // written into the series row.
  const occurrenceDay = event?.is_recurring && instanceDate ? instanceDate : null;
  const [scope, setScope] = useState<Scope>('series');
  const editingOccurrence = !!occurrenceDay && scope === 'occurrence';

  // ---- Form state ----
  const [title, setTitle]           = useState(event?.title ?? prefill?.title ?? '');
  const [allDay, setAllDay]         = useState(event?.is_all_day ?? false);
  const [startVal, setStartVal]     = useState(
    event    ? (event.is_all_day ? toLocalDate(event.start_time) : toLocalDT(event.start_time))
    : startISO ? toLocalDT(startISO)
    : (date  ? `${date}T09:00` : toLocalDT(nextQuarterHour()))
  );
  const [endVal, setEndVal]         = useState(
    event  ? (event.is_all_day ? toLocalDate(event.end_time) : toLocalDT(event.end_time))
    : endISO ? toLocalDT(endISO)
    : (date  ? `${date}T10:00` : toLocalDT(new Date(nextQuarterHour().getTime() + 3_600_000)))
  );
  const [calendarId, setCalendarId] = useState(event?.calendar_id ?? prefill?.calendarId ?? timelines[0]?.id ?? 0);
  const [reminder, setReminder]     = useState(event?.reminder_minutes ?? 0);
  const [reminderSource, setReminderSource] = useState<'user' | 'inferred' | 'none'>(
    event?.reminder_source === 'inferred' ? 'inferred' : event?.reminder_source === 'user' ? 'user' : 'none'
  );
  const [location, setLocation]     = useState(event?.location ?? '');
  const [travelTime, setTravelTime] = useState<number>(event?.travel_time_minutes ?? 0);
  const [eventType, setEventType]   = useState<'' | 'lecture' | 'lab' | 'office_hours' | 'other'>(event?.event_type ?? '');
  const [prepMinutes, setPrepMinutes] = useState<number>(event?.prep_minutes ?? 0);
  const [description, setDescription] = useState(event?.description ?? prefill?.description ?? '');
  const [checklist, setChecklist]   = useState<ChecklistItem[]>(parseChecklist(event?.checklist ?? ''));

  // Recurrence
  const [recurring, setRecurring]   = useState(event?.is_recurring ?? prefill?.isRecurring ?? false);
  const [recurDays, setRecurDays]   = useState<number[]>(() => {
    const src = event?.recurrence_days ?? (event ? '' : prefill?.recurrenceDays) ?? '';
    return src ? src.split(',').map(Number).filter(n => !isNaN(n)) : [];
  });
  const [recurEnd, setRecurEnd]     = useState(event?.recurrence_end ? toLocalDate(event.recurrence_end) : '');
  // Per-day times: a day without an entry uses the series time.
  const [perDay, setPerDay]         = useState<DayTimes>(() => readPerDay(event?.per_day_times));
  const [sameTime, setSameTime]     = useState(() => Object.keys(readPerDay(event?.per_day_times)).length === 0);
  const [skipDates, setSkipDates]   = useState(event?.skipped_dates ?? '');
  const [skipDraft, setSkipDraft]   = useState('');

  // Task board status
  const [isOnTaskBoard, setIsOnTaskBoard] = useState(false);
  const [taskId, setTaskId] = useState<number | null>(null);

  const [conflictWarning, setConflictWarning] = useState('');
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Course link. Events link to a course through an Assignment row
  // (course_id + event_id) — the same mechanism the syllabus import uses.
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState<number | null>(null);
  const [initialCourseId, setInitialCourseId] = useState<number | null>(null);
  const [assignmentId, setAssignmentId] = useState<number | null>(null);
  useEffect(() => { listCourses().then(setCourses).catch(() => {}); }, []);
  useEffect(() => {
    if (!event?.id) return;
    let cancelled = false;
    listAssignments({ event_id: event.id }).then(rows => {
      if (cancelled || rows.length === 0) return;
      setCourseId(rows[0].course_id);
      setInitialCourseId(rows[0].course_id);
      setAssignmentId(rows[0].id);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [event?.id]);

  // Dependencies
  const [allEvents, setAllEvents] = useState<Event[]>([]);
  const [dependsOnId, setDependsOnId] = useState<number | null>(event?.depends_on_event_id ?? null);
  const [dependsOffset, setDependsOffset] = useState<number>(event?.depends_offset_minutes ?? 0);
  useEffect(() => { listEvents().then(evs => setAllEvents(evs.filter(e => e.id !== event?.id))).catch(() => {}); }, [event?.id]);
  const [suggestions, setSuggestions] = useState<ConflictSuggestion[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);

  // Duration tracking
  const [actualStart, setActualStart] = useState<string | null>(event?.actual_start ?? null);
  const [actualEnd,   setActualEnd]   = useState<string | null>(event?.actual_end   ?? null);

  // "Missed" opt-in marker — drives the Mark/Unmark action.
  const [missedAt, setMissedAt] = useState<string | null>(event?.missed_at ?? null);

  // Load task board status for existing events
  useEffect(() => {
    if (!isEdit || !event) return;
    listTasks().then(tasks => {
      const t = tasks.find(t => t.event_id === event.id);
      if (t) { setIsOnTaskBoard(true); setTaskId(t.id); }
    }).catch(() => {});
  }, [isEdit, event]);

  const selectedTimeline = timelines.find(t => t.id === calendarId);

  // ModalRoot refetches timelines when a modal opens, so a brand-new event can
  // mount before they arrive and sit on calendar_id 0 (which the backend
  // rejects) while the <select> visually shows the first option. Adopt the
  // first real timeline (or the prefill) as soon as the list lands.
  useEffect(() => {
    if (timelines.length === 0 || timelines.some(t => t.id === calendarId)) return;
    const preferred = prefill?.calendarId && timelines.some(t => t.id === prefill.calendarId)
      ? prefill.calendarId
      : timelines[0]!.id;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing derived default once data arrives
    setCalendarId(preferred);
  }, [timelines, calendarId, prefill?.calendarId]);

  // ---- Clock-in / Clock-out ----
  async function handleClock(action: 'in' | 'out') {
    if (!event?.id) return;
    try {
      const updated = await clockEvent(event.id, action);
      setActualStart(updated.actual_start ?? null);
      setActualEnd(updated.actual_end ?? null);
      onSaved();
    } catch {
      addNotification({ type: 'error', title: action === 'in' ? 'Could not start tracking' : 'Could not stop tracking' });
    }
  }

  // ---- Checklist helpers ----
  const addChecklistItem = useCallback(() => {
    setChecklist(prev => [...prev, { text: '', done: false }]);
  }, []);
  const toggleChecklistItem = useCallback((idx: number) => {
    setChecklist(prev => prev.map((item, i) => i === idx ? { ...item, done: !item.done } : item));
  }, []);
  const updateChecklistText = useCallback((idx: number, text: string) => {
    setChecklist(prev => prev.map((item, i) => i === idx ? { ...item, text } : item));
  }, []);
  const removeChecklistItem = useCallback((idx: number) => {
    setChecklist(prev => prev.filter((_, i) => i !== idx));
  }, []);

  // ---- Conflict verdict reset ----
  // Changing the time / timeline / all-day invalidates a prior conflict verdict —
  // clear it so the next save re-runs the pre-check instead of writing straight away.
  const resetConfirm = useCallback(() => {
    setNeedsConfirm(false);
    setConflictWarning('');
    setSuggestions([]);
    setSuggestionsOpen(false);
  }, []);
  const changeStart = useCallback((v: string) => { setStartVal(v); resetConfirm(); }, [resetConfirm]);
  const changeEnd   = useCallback((v: string) => { setEndVal(v);   resetConfirm(); }, [resetConfirm]);

  // ---- Date / time parts (structured inputs over the datetime-local strings) ----
  const startDate = startVal.slice(0, 10);
  const startTime = startVal.slice(11, 16) || '09:00';
  const endDate   = endVal.slice(0, 10);
  const endTime   = endVal.slice(11, 16) || '10:00';
  const [showEndDate, setShowEndDate] = useState(() => !allDay && startDate !== endDate);
  const durationMs = new Date(endVal).getTime() - new Date(startVal).getTime();

  // ---- Per-day times ----
  const repeatDays = [...recurDays].sort((a, b) => a - b);
  const usesPerDay = recurring && !allDay && !sameTime;
  const dayTimes = (d: number) => perDay[d] ?? { start: startTime, end: endTime };
  const perDayInvalid = usesPerDay && hasInvalidDay(recurDays, perDay, startTime, endTime);
  const setDayTime = (d: number, key: 'start' | 'end', v: string) => {
    if (!v) return;
    setPerDay(prev => ({ ...prev, [d]: { ...(prev[d] ?? { start: startTime, end: endTime }), [key]: v } }));
  };
  const toggleSameTime = (next: boolean) => {
    setSameTime(next);
    setPerDay(next ? {} : Object.fromEntries(repeatDays.map(d => [d, dayTimes(d)])));
  };
  const copyDayToAll = (d: number) => {
    const t = dayTimes(d);
    setPerDay(Object.fromEntries(repeatDays.map(x => [x, { ...t }])));
  };

  const shiftBoth = useCallback((newStartLocal: string) => {
    // Preserve duration: move end by the same delta as start.
    const dur = new Date(endVal).getTime() - new Date(startVal).getTime();
    const ns = new Date(newStartLocal);
    changeStart(newStartLocal);
    if (!isNaN(ns.getTime()) && isFinite(dur) && dur > 0) changeEnd(toLocalDT(new Date(ns.getTime() + dur).toISOString()));
  }, [startVal, endVal, changeStart, changeEnd]);

  const onDateChange = (d: string) => {
    if (!d) return;
    if (allDay) {
      changeStart(d);
      if (!endVal || endVal < d) changeEnd(d);
      return;
    }
    shiftBoth(`${d}T${startTime}`);
  };
  const onStartTimeChange = (t: string) => { if (t) shiftBoth(`${startDate}T${t}`); };
  const onEndTimeChange   = (t: string) => { if (t) changeEnd(`${endDate || startDate}T${t}`); };
  const onEndDateChange   = (d: string) => { if (d) changeEnd(allDay ? d : `${d}T${endTime}`); };

  // A repeat starts on the weekday the event is on, the one the user expects.
  const toggleRecurring = (next: boolean) => {
    if (allDay) return;
    setRecurring(next);
    if (next && recurDays.length === 0) setRecurDays([new Date(`${startDate}T00:00`).getDay()]);
  };

  // The times the event had before All day turned on, given back when it turns off.
  const timesBeforeAllDay = useRef<{ start: string; end: string } | null>(null);
  const toggleAllDay = (next: boolean) => {
    setAllDay(next);
    resetConfirm();
    if (next) {
      timesBeforeAllDay.current = { start: startTime, end: endTime };
      setStartVal(startDate);
      setEndVal(endDate || startDate);
      if (recurring) setRecurring(false);
      setShowEndDate(false);
    } else {
      // An event that was all day from the start gets the 09:00 to 10:00 default.
      const t = timesBeforeAllDay.current ?? { start: startTime, end: endTime };
      const lastDay = endDate || startDate;
      setStartVal(`${startDate}T${t.start}`);
      setEndVal(`${lastDay}T${t.end}`);
      setShowEndDate(lastDay !== startDate);
    }
  };

  const changeScope = (next: Scope) => {
    if (!event || !occurrenceDay || next === scope) return;
    const r = next === 'occurrence' ? occurrenceRange(event, occurrenceDay) : seriesRange(event);
    setScope(next);
    setAllDay(event.is_all_day);
    setStartVal(r.start);
    setEndVal(r.end);
    setShowEndDate(!event.is_all_day && r.start.slice(0, 10) !== r.end.slice(0, 10));
    resetConfirm();
  };

  const applyNaturalStart = useCallback((localDT: string) => {
    if (allDay) {
      const d = localDT.slice(0, 10);
      changeStart(d);
      if (!endVal || endVal < d) changeEnd(d);
    } else {
      shiftBoth(localDT);
    }
  }, [allDay, endVal, changeStart, changeEnd, shiftBoth]);

  // ---- Payload ----
  // Auto-clear-on-save: when called with no opts (the regular handleSubmit
  // path), `missed_at` goes out as null. Saving a marked event via the regular
  // Save button therefore unmarks it — the user implicitly recovered it.
  const buildPayload = useCallback((opts?: { missedAt?: string | null }) => {
    // Timed events are stored as naive LOCAL ISO ("YYYY-MM-DDTHH:mm:ss"), the
    // same shape the seed data, ICS import and the tray/iOS clients use. The
    // datetime-local inputs already hold that form minus the seconds; never
    // round-trip through toISOString(), which would emit UTC "Z" strings and
    // mix aware/naive timestamps in the DB.
    const start = allDay ? `${startVal}T00:00:00` : toNaiveLocalISO(startVal);
    const end   = allDay ? `${endVal}T23:59:59`   : toNaiveLocalISO(endVal);
    return {
      title: title.trim(),
      start_time: start,
      end_time: end,
      is_all_day: allDay,
      calendar_id: calendarId,
      reminder_minutes: reminder,
      reminder_source: reminderSource,
      depends_on_event_id: dependsOnId,
      depends_offset_minutes: dependsOffset,
      location: location.trim() || null,
      travel_time_minutes: minutesOrNull(travelTime),
      event_type: eventType || null,
      prep_minutes: eventType === 'lecture' ? minutesOrNull(prepMinutes) : null,
      description,
      checklist: JSON.stringify(cleanChecklist(checklist)),
      is_recurring: recurring,
      recurrence_days: recurring ? recurDays.join(',') : '',
      recurrence_end: recurEnd,
      skipped_dates: skipDates,
      unique_description: event?.unique_description ?? '',
      external_uid: event?.external_uid ?? '',
      timezone: event?.timezone ?? 'local',
      per_day_times: recurring && !allDay && !sameTime
        ? JSON.stringify(Object.fromEntries([...recurDays].sort((a, b) => a - b).map(d => [
            d, perDay[d] ?? { start: startVal.slice(11, 16), end: endVal.slice(11, 16) },
          ])))
        : '',
      missed_at: opts?.missedAt ?? null,
      course_id: courseId,
    };
  }, [title, allDay, startVal, endVal, calendarId, reminder, reminderSource, location, travelTime,
      eventType, prepMinutes, description, checklist, recurring, recurDays, recurEnd, skipDates,
      perDay, sameTime, dependsOnId, dependsOffset, event, courseId]);

  // Client-side validation: end must be after start. Blocks the save.
  const endInvalid = allDay
    ? (!!endVal && !!startVal && endVal < startVal)
    : (new Date(endVal).getTime() <= new Date(startVal).getTime());
  // A weekly repeat with no day ticked is drawn on no date at all.
  const noRepeatDay = recurring && !editingOccurrence && recurDays.length === 0;
  // So is one that ends before the first date it would repeat on.
  const endsBeforeFirst = recurring && !editingOccurrence && !noRepeatDay
    && !!recurEnd && recurEnd < firstRepeatDay(startDate, recurDays);
  const cannotSave = !title.trim() || endInvalid || perDayInvalid || noRepeatDay || endsBeforeFirst;

  // Keep the Assignment row that links this event to a course in step with the
  // course picker (create / move / unlink). Never blocks the event save.
  const syncCourseLink = useCallback(async (eventId: number, startISO: string, eventTitle: string) => {
    try {
      const due = startISO.slice(0, 10);
      if (courseId && !assignmentId) {
        const a = await createAssignment({ course_id: courseId, title: eventTitle, due_date: due, weight_category: null, score: null, max_score: null, event_id: eventId });
        setAssignmentId(a.id);
      } else if (courseId && assignmentId && courseId !== initialCourseId) {
        await updateAssignment(assignmentId, { course_id: courseId, title: eventTitle, due_date: due });
      } else if (!courseId && assignmentId) {
        await deleteAssignment(assignmentId);
        setAssignmentId(null);
      }
      setInitialCourseId(courseId);
    } catch {
      addNotification({ type: 'warning', title: 'Course link not saved', message: 'The event was saved, but linking it to the course failed.' });
    }
  }, [courseId, assignmentId, initialCourseId, addNotification]);

  // The single write. Only runs once the conflict pre-check has cleared or the
  // user has explicitly confirmed "Save anyway" — never before.
  const performWrite = useCallback(async (times?: { start_time: string; end_time: string }) => {
    const payload = { ...buildPayload(), ...times };
    let createdEvent: Event | null = null;
    let savedEvent: Event;

    if (editingOccurrence && event && occurrenceDay) {
      // A one-off copy for this date, then the date leaves the series. The copy
      // is local-only: no recurrence, no import uid, no course link.
      const series = event;
      const day = occurrenceDay;
      const copyPayload = {
        ...payload,
        is_recurring: false, recurrence_days: '', recurrence_end: '', skipped_dates: '',
        per_day_times: '', external_uid: '', course_id: null,
      };
      const { event: copy } = await createEvent(copyPayload);
      try {
        await skipEventDate(series.id, { date: day });
      } catch (err) {
        await deleteEvent(copy.id).catch(() => {});
        throw err;
      }
      savedEvent = copy;
      let copyId = copy.id;
      pushUndo({
        label: `Edit ${shortDate(day)} of "${series.title}"`,
        undo: async () => { await deleteEvent(copyId); await unskipEventDate(series.id, { date: day }); },
        redo: async () => {
          copyId = (await createEvent(copyPayload)).event.id;
          await skipEventDate(series.id, { date: day });
        },
      });
    } else if (isEdit && event) {
      const prev = event;
      const { event: updated, dependents = [] } = await updateEvent(event.id, payload);
      savedEvent = updated;
      pushUndo({
        label: `Edit "${prev.title}"`,
        undo: async () => { await updateEvent(event.id, prev as Parameters<typeof updateEvent>[1]); },
        redo: async () => { await updateEvent(event.id, payload); },
      });
      await syncCourseLink(event.id, payload.start_time, payload.title);
      if (dependents.length > 0) {
        const eid = event.id;
        addNotification({
          type: 'warning',
          title: `Move ${dependents.length} dependent event(s)?`,
          message: dependents.map(d => d.title).join(', '),
          actionable: true,
          actionLabel: 'Yes, cascade',
          actionFn: async () => { await cascadeDependents(eid); onSaved(); },
        });
      }
    } else {
      const { event: created } = await createEvent(payload);
      createdEvent = created;
      savedEvent = created;
      // Redo re-creates from the same payload under a new id; undo removes
      // whichever copy is live.
      let liveId = created.id;
      pushUndo({
        label: `Create "${created.title}"`,
        undo: async () => { await deleteEvent(liveId); },
        redo: async () => { liveId = (await createEvent(payload)).event.id; },
      });
      await syncCourseLink(created.id, payload.start_time, payload.title);
    }

    const sw = checkSleepWindow(payload.start_time, payload.end_time, !!payload.is_all_day);
    if (sw) {
      addNotification({
        type: 'warning',
        title: 'Past sleep window',
        message: sw.message,
        collapseKey: 'sleep-window',
        autoRemoveMs: 6000,
      });
    }

    onSaved();
    onEventSaved?.(savedEvent);

    if (!isEdit && createdEvent && isExamLike(createdEvent.title)) {
      openStudyBlock(createdEvent, stripExamWord(createdEvent.title));
    } else {
      close();
    }
  }, [isEdit, event, editingOccurrence, occurrenceDay, buildPayload, pushUndo, onSaved, onEventSaved, close, openStudyBlock, addNotification, syncCourseLink]);

  const handleSubmit = async () => {
    if (cannotSave || saving) return;
    setSaving(true);
    try {
      // First click (not yet confirmed): dry-run the conflict check and, if it
      // overlaps, warn + offer alternatives WITHOUT writing. The second click
      // ("Save anyway") skips the check and performs the single write.
      if (!needsConfirm) {
        const p = buildPayload();
        let conflicts: Array<{ id: number; title: string; conflict_type?: string }> = [];
        try {
          const res = await checkConflicts({
            start_time: p.start_time, end_time: p.end_time,
            calendar_id: p.calendar_id, exclude_event_id: event?.id ?? null,
          });
          conflicts = res.conflicts;
        } catch { /* if the pre-check itself fails, fall through and let the write proceed */ }

        if (conflicts.length) {
          const names = conflicts.map(c => (
            c.conflict_type === 'travel' ? `the travel buffer for "${c.title}"`
            : c.conflict_type === 'prep' ? `the prep buffer for "${c.title}"`
            : `"${c.title}"`
          )).join(', ');
          setConflictWarning(`Overlaps with ${names}.`);
          setNeedsConfirm(true);
          setSuggestions([]);
          setSuggestionsOpen(false);
          resolveConflict({
            event: { title: p.title, start_time: p.start_time, end_time: p.end_time, calendar_id: p.calendar_id },
            conflicts: conflicts.map(c => ({ id: c.id, title: c.title })),
          }).then(res => {
            if (res.suggestions.length) { setSuggestions(res.suggestions); setSuggestionsOpen(true); }
          }).catch(() => { /* silently ignore */ });
          return; // nothing written yet
        }
      }
      await performWrite();
    } catch {
      addNotification({ type: 'error', title: 'Save failed', message: 'Could not save the event.' });
    } finally {
      setSaving(false);
    }
  };

  // A dirty editor must not be lost to a stray scrim click. Snapshot the
  // initial field values on first render and compare each render.
  const currentSnapshot = JSON.stringify({
    title, allDay, startVal, endVal, calendarId, reminder, reminderSource,
    location, travelTime, eventType, prepMinutes, description,
    checklist: JSON.stringify(checklist), recurring, recurDays: recurDays.join(','),
    recurEnd, skipDates, dependsOnId, dependsOffset, missedAt, scope,
    perDay: usesPerDay ? repeatDays.map(d => dayTimes(d)) : null,
  });
  const [initialSnapshot] = useState(() => currentSnapshot);
  const dirty = currentSnapshot !== initialSnapshot || courseId !== initialCourseId;

  // ---- Delete ----
  const doDeleteAll = useCallback(async () => {
    if (!event) return;
    const snapshot = { ...event };
    try {
      await deleteEvent(event.id);
    } catch {
      addNotification({ type: 'error', title: 'Could not delete the event' });
      return;
    }
    // Undo restores the event under a new id; redo deletes that restored copy.
    let liveId = event.id;
    pushUndo({
      label: `Delete "${event.title}"`,
      undo: async () => { const { id: _id, ...p } = snapshot; liveId = (await createEvent(p)).event.id; },
      redo: async () => { await deleteEvent(liveId); },
    });
    onSaved();
    close();
  }, [event, pushUndo, onSaved, close, addNotification]);

  // Delete an occurrence of a recurring series = append it to skipped_dates.
  const doDeleteOccurrence = useCallback(async () => {
    if (!event || !instanceDate) return;
    try {
      await skipEventDate(event.id, { date: instanceDate });
    } catch {
      addNotification({ type: 'error', title: 'Could not delete this date' });
      return;
    }
    pushUndo({
      // Restore via the dedicated unskip route — a partial `{ skipped_dates }`
      // PUT would 422 against EventBase (required title/start/end/calendar_id).
      label: `Skip ${instanceDate} of "${event.title}"`,
      undo: async () => { await unskipEventDate(event.id, { date: instanceDate }); },
      redo: async () => { await skipEventDate(event.id, { date: instanceDate }); },
    });
    onSaved();
    close();
  }, [event, instanceDate, pushUndo, onSaved, close, addNotification]);

  const handleDelete = useCallback(async () => {
    if (!event) return;
    const ok = await confirmDialog({
      title: `Delete "${event.title}"?`,
      description: 'The event is removed from your calendar. You can undo this afterwards.',
      destructive: true,
      confirmLabel: 'Delete',
    });
    if (ok) await doDeleteAll();
  }, [event, doDeleteAll]);

  const handleDeleteSeries = useCallback(async () => {
    if (!event) return;
    const ok = await confirmDialog({
      title: `Delete every occurrence of "${event.title}"?`,
      description: 'The whole repeating series is removed. You can undo this afterwards.',
      destructive: true,
      confirmLabel: 'Delete series',
    });
    if (ok) await doDeleteAll();
  }, [event, doDeleteAll]);

  const handleMarkToggle = useCallback(async () => {
    if (!event) return;
    const previous = missedAt;
    const next = previous ? null : new Date().toISOString();
    try {
      await updateEvent(event.id, buildPayload({ missedAt: next }));
    } catch {
      addNotification({ type: 'error', title: previous ? 'Could not unmark the event' : 'Could not mark the event as missed' });
      return;
    }
    setMissedAt(next);
    pushUndo({
      label: previous ? `Unmark "${event.title}"` : `Mark "${event.title}" as missed`,
      undo: async () => { await updateEvent(event.id, buildPayload({ missedAt: previous })); },
      redo: async () => { await updateEvent(event.id, buildPayload({ missedAt: next })); },
    });
    onSaved();
    close();
  }, [event, missedAt, buildPayload, pushUndo, onSaved, close, addNotification]);

  const handleAddToTaskBoard = useCallback(async () => {
    if (!event) return;
    if (isOnTaskBoard && taskId !== null) {
      try {
        await deleteTask(taskId);
      } catch {
        addNotification({ type: 'error', title: 'Could not remove from the task board' });
        return;
      }
      setIsOnTaskBoard(false);
      setTaskId(null);
      addNotification({ type: 'info', title: 'Removed from task board', autoRemoveMs: 2500 });
    } else {
      let t;
      try {
        t = await createTask({ event_id: event.id, is_complete: false, note: '', status: 'backlog', priority: 'med', due_date: '' });
      } catch {
        addNotification({ type: 'error', title: 'Could not add to the task board' });
        return;
      }
      setIsOnTaskBoard(true);
      setTaskId(t.id);
      addNotification({ type: 'success', title: 'Added to task board', autoRemoveMs: 2500 });
    }
  }, [event, isOnTaskBoard, taskId, addNotification]);

  const handleSaveAsTemplate = useCallback(async () => {
    const name = await promptDialog({
      title: 'Save as template',
      description: 'Reuses this event’s title, duration, timeline and recurrence.',
      label: 'Template name',
      placeholder: 'e.g. Weekly standup',
      defaultValue: title.trim(),
      validate: v => (v.trim() ? null : 'Enter a name for the template'),
      confirmLabel: 'Save template',
    });
    if (!name) return;
    try {
      await createTemplate({
        name: name.trim(), title: title.trim(), description,
        duration_minutes: Math.round((new Date(endVal).getTime() - new Date(startVal).getTime()) / 60_000) || 60,
        is_recurring: recurring, recurrence_days: recurDays.join(','), calendar_id: calendarId,
      });
      addNotification({ type: 'success', title: 'Template saved', message: `"${name.trim()}" added to templates`, autoRemoveMs: 3000 });
    } catch {
      addNotification({ type: 'error', title: 'Could not save template' });
    }
  }, [title, description, startVal, endVal, recurring, recurDays, calendarId, addNotification]);

  const toggleRecurDay = useCallback((dow: number) => {
    setRecurDays(prev => prev.includes(dow) ? prev.filter(d => d !== dow) : [...prev, dow]);
  }, []);

  // Skip-dates as a removable chip list backed by the comma string.
  const skipDatesList = skipDates.split(',').map(s => s.trim()).filter(Boolean);
  const addSkipDate = useCallback(() => {
    const d = skipDraft.trim();
    if (!d) return;
    setSkipDates(prev => {
      const list = prev.split(',').map(s => s.trim()).filter(Boolean);
      if (!list.includes(d)) list.push(d);
      list.sort();
      return list.join(',');
    });
    setSkipDraft('');
  }, [skipDraft]);
  const removeSkipDate = useCallback((d: string) => {
    setSkipDates(prev => prev.split(',').map(s => s.trim()).filter(Boolean).filter(x => x !== d).join(','));
  }, []);

  // Apply a suggested alternative slot directly (writes immediately), through
  // the same write as Save so the scope rules hold.
  const applySuggestion = useCallback(async (sug: ConflictSuggestion) => {
    try {
      await performWrite({ start_time: sug.start, end_time: sug.end });
    } catch {
      addNotification({ type: 'error', title: 'Could not apply that time' });
    }
  }, [performWrite, addNotification]);

  // ⌘/Ctrl+Enter saves from anywhere in the sheet.
  const onFormKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  // ---- Footer menus ----
  const missedBtn = getMissedButtonState(event, missedAt);
  const moreItems: MenuEntry[] = [
    { id: 'template', label: 'Save as template', icon: Icons.bookmark, onSelect: () => { void handleSaveAsTemplate(); } },
    ...(isEdit ? [
      { id: 'task', label: isOnTaskBoard ? 'Remove from task board' : 'Add to task board', icon: Icons.tasks, checked: isOnTaskBoard, onSelect: () => { void handleAddToTaskBoard(); } },
      ...(missedBtn.visible && !editingOccurrence ? [{ id: 'missed', label: missedBtn.label ?? 'Mark as missed', icon: Icons.flag, onSelect: () => { void handleMarkToggle(); } }] : []),
    ] : []),
  ];
  const deleteItems: MenuEntry[] = [
    ...(instanceDate ? [{ id: 'occ', label: 'This occurrence', icon: Icons.calendar, onSelect: () => { void doDeleteOccurrence(); } }] : []),
    { id: 'all', label: 'All occurrences', icon: Icons.trash, danger: true, onSelect: () => { void handleDeleteSeries(); } },
  ];

  // The subtitle names what was opened: the clicked date for an occurrence.
  const subtitle = !event ? undefined
    : occurrenceDay
      ? (event.is_all_day ? shortDate(occurrenceDay) : formatDT(occurrenceRange(event, occurrenceDay).start))
      : (event.is_all_day ? shortDate(toLocalDate(event.start_time)) : formatDT(toLocalDT(event.start_time)));

  const trackedMin = actualStart && actualEnd
    ? Math.round((new Date(actualEnd).getTime() - new Date(actualStart).getTime()) / 60000)
    : null;

  return (
    <ModalShell
      variant="sheet"
      title={isEdit ? 'Edit event' : 'New event'}
      subtitle={subtitle}
      onClose={close}
      confirmOnClose={dirty}
    >
      <div className={styles.form} onKeyDown={onFormKeyDown}>

        {isLocked && (
          <ModalNotice tone="info" icon={<Icon d={Icons.lock} size={13} />}>
            Time set by an availability booking — the notes are read-only.
          </ModalNotice>
        )}

        {/* Title + timeline */}
        <div className={styles.titleBlock}>
          <input
            id={`${ids}-title`}
            className={styles.titleInput}
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Event title"
            aria-label="Event title"
            autoFocus
            data-autofocus
          />
          <div className={styles.tlRow}>
            <TLDot color={selectedTimeline?.color ?? 'var(--accent)'} size={10} />
            <div className={styles.tlSelect}>
              <Select
                size="sm"
                value={calendarId}
                aria-label="Timeline"
                onChange={e => { setCalendarId(Number(e.target.value)); resetConfirm(); }}
              >
                {timelines.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </div>
          </div>
        </div>

        {event && occurrenceDay && (
          <div className={styles.scope}>
            <Segmented
              size="sm"
              aria-label="Apply changes to"
              value={scope}
              onChange={changeScope}
              options={[{ value: 'series', label: 'All events' }, { value: 'occurrence', label: 'This event' }]}
            />
            <p className={styles.scopeHint}>
              {scope === 'series'
                ? `Editing all events in the series, which starts ${shortDate(toLocalDate(event.start_time))}.`
                : `Editing only ${shortDate(occurrenceDay)}. The rest of the series stays as it is.`}
            </p>
          </div>
        )}

        {/* When */}
        <Row icon={Icons.clock} label="When">
          {allDay ? (
            <div className={styles.inline}>
              <div className={styles.dateInput}><Input type="date" value={startVal} aria-label="Start date" onChange={e => onDateChange(e.target.value)} /></div>
              <span className={styles.dash} aria-hidden="true">→</span>
              <div className={styles.dateInput}><Input type="date" value={endVal} aria-label="End date" onChange={e => onEndDateChange(e.target.value)} invalid={endInvalid} /></div>
            </div>
          ) : (
            <>
              <div className={styles.inline}>
                <div className={styles.dateInput}><Input type="date" value={startDate} aria-label="Date" onChange={e => onDateChange(e.target.value)} /></div>
                <div className={styles.timeRange}>
                  <div className={styles.timeInput}><Input type="time" step={300} value={startTime} aria-label="Start time" onChange={e => onStartTimeChange(e.target.value)} /></div>
                  <span className={styles.dash} aria-hidden="true">–</span>
                  <div className={styles.timeInput}><Input type="time" step={300} value={endTime} aria-label="End time" onChange={e => onEndTimeChange(e.target.value)} invalid={endInvalid} /></div>
                </div>
              </div>
              {showEndDate && (
                <div className={styles.inline}>
                  <span className={styles.subLabel}>Ends on</span>
                  <div className={styles.dateInput}><Input type="date" value={endDate} aria-label="End date" onChange={e => onEndDateChange(e.target.value)} invalid={endInvalid} /></div>
                </div>
              )}
            </>
          )}
          <div className={styles.sub}>
            <Switch size="sm" checked={allDay} onChange={toggleAllDay} label="All day" />
            <div className={styles.subRight}>
              {!allDay && !showEndDate && (
                <Button variant="subtle" size="sm" onClick={() => setShowEndDate(true)}>Ends another day</Button>
              )}
              {!allDay && durationMs > 0 && <span className={styles.durationHint}>{formatDuration(durationMs)}</span>}
            </div>
          </div>
          {endInvalid && <div className={styles.validation} role="alert">End must be after start.</div>}
          <NLTimeInput onResolved={applyNaturalStart} />
        </Row>

        {/* Repeat (not for a one-off copy of one date) */}
        {!editingOccurrence && <Row icon={Icons.repeat} label="Repeat" active={recurring}>
          <Switch
            size="sm"
            checked={recurring}
            onChange={toggleRecurring}
            disabled={allDay}
            label={recurring ? 'Repeats weekly' : 'Does not repeat'}
            description={allDay ? 'All-day events can’t repeat' : undefined}
          />
          {recurring && (
            <>
              <div
                className={styles.dowRow}
                role="group"
                aria-label="Repeat on"
                aria-describedby={noRepeatDay ? `${ids}-days-error` : undefined}
              >
                {DOW.map((d, i) => {
                  const on = recurDays.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      className={[styles.dow, on ? styles.dowOn : ''].join(' ')}
                      aria-pressed={on}
                      aria-label={DOW_FULL[i]}
                      onClick={() => toggleRecurDay(i)}
                    >{d}</button>
                  );
                })}
              </div>
              {noRepeatDay && <div id={`${ids}-days-error`} className={styles.validation} role="alert">Pick at least one day.</div>}
              {repeatDays.length > 0 && (
                <div className={styles.perDay}>
                  <Switch size="sm" checked={sameTime} onChange={toggleSameTime} label="Same time every day" />
                  {!sameTime && (
                    <div className={styles.dayTimes} role="group" aria-label="Time for each day">
                      {repeatDays.map(d => {
                        const t = dayTimes(d);
                        return (
                          <div key={d} className={styles.dayTime}>
                            <span className={styles.dayName}>{DOW_FULL[d]}</span>
                            <div className={styles.timeRange}>
                              <div className={styles.timeInput}><Input type="time" step={300} value={t.start} aria-label={`${DOW_FULL[d]} start`} onChange={e => setDayTime(d, 'start', e.target.value)} /></div>
                              <span className={styles.dash} aria-hidden="true">–</span>
                              <div className={styles.timeInput}><Input type="time" step={300} value={t.end} aria-label={`${DOW_FULL[d]} end`} onChange={e => setDayTime(d, 'end', e.target.value)} invalid={t.end <= t.start} /></div>
                            </div>
                            <IconButton icon={Icons.copy} label={`Copy ${DOW_FULL[d]} to every day`} variant="ghost" size="sm" onClick={() => copyDayToAll(d)} />
                          </div>
                        );
                      })}
                      {perDayInvalid && <div className={styles.validation} role="alert">Each day must end after it starts.</div>}
                    </div>
                  )}
                </div>
              )}
              <div className={styles.grid2}>
                <Field label="Ends" htmlFor={`${ids}-recur-end`} error={endsBeforeFirst ? 'Ends before the first repeat.' : undefined}>
                  <Input id={`${ids}-recur-end`} type="date" value={recurEnd} onChange={e => setRecurEnd(e.target.value)} invalid={endsBeforeFirst} />
                </Field>
                <Field label="Skip a date" htmlFor={`${ids}-skip`}>
                  <div className={styles.inline}>
                    <div className={styles.grow}><Input id={`${ids}-skip`} type="date" value={skipDraft} onChange={e => setSkipDraft(e.target.value)} /></div>
                    <IconButton icon={Icons.plus} label="Add skipped date" variant="ghost" onClick={addSkipDate} disabled={!skipDraft.trim()} />
                  </div>
                </Field>
              </div>
              {skipDatesList.length > 0 && (
                <div className={styles.chips} aria-label="Skipped dates">
                  {skipDatesList.map(d => (
                    <span key={d} className={styles.chip}>
                      {d}
                      <button type="button" className={styles.chipRemove} onClick={() => removeSkipDate(d)} aria-label={`Remove ${d}`}>
                        <Icon d={Icons.x} size={10} strokeWidth={2.25} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </Row>}

        {/* Location + travel */}
        <Row icon={Icons.mapPin} label="Location">
          <div className={styles.inline}>
            <div className={styles.grow}>
              <Input placeholder="Add a location" value={location} aria-label="Location" onChange={e => setLocation(e.target.value)} />
            </div>
            <div className={styles.travelWrap}>
              <div className={styles.travelInput}>
                <Input type="number" min={0} step={5} placeholder="0" value={travelTime || ''} aria-label="Travel time in minutes" onChange={e => setTravelTime(Number(e.target.value))} onBlur={() => setTravelTime(nonNegativeMinutes)} />
              </div>
              <span className={styles.unit}>min travel</span>
            </div>
          </div>
        </Row>

        {/* Reminder */}
        <Row icon={Icons.alarm} label="Reminder">
          <Field
            label="Reminder"
            htmlFor={`${ids}-reminder`}
            labelRight={reminderSource === 'inferred' ? <Badge tone="accent" size="sm" icon={Icons.sparkles} title="Suggested from the event title">Suggested</Badge> : undefined}
          >
            <Select id={`${ids}-reminder`} value={reminder} onChange={e => { setReminder(Number(e.target.value)); setReminderSource('user'); }}>
              {REMINDER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
          </Field>
        </Row>

        {/* Course (the series keeps the link; a one-off copy has none) */}
        {courses.length > 0 && !editingOccurrence && (
          <Row icon={Icons.graduation} label="Course" active={!!courseId}>
            <Field label="Course" htmlFor={`${ids}-course`} hint={courseId ? 'Shows up as an assignment for this course.' : undefined}>
              <Select
                id={`${ids}-course`}
                value={courseId ?? ''}
                onChange={e => {
                  const val = Number(e.target.value) || null;
                  setCourseId(val);
                  // Auto-set timeline to the course's default if available
                  const c = courses.find(c => c.id === val);
                  if (c?.timeline_id) { setCalendarId(c.timeline_id); resetConfirm(); }
                }}
              >
                <option value="">No course</option>
                {courses.map(c => <option key={c.id} value={c.id}>{c.name}{c.code ? ` (${c.code})` : ''}</option>)}
              </Select>
            </Field>
          </Row>
        )}

        {/* Type + prep */}
        <Row icon={Icons.tag} label="Type">
          <div className={styles.grid2}>
            <Field label="Event type" htmlFor={`${ids}-type`}>
              <Select id={`${ids}-type`} value={eventType} onChange={e => setEventType(e.target.value as typeof eventType)}>
                <option value="">None</option>
                <option value="lecture">Lecture</option>
                <option value="lab">Lab</option>
                <option value="office_hours">Office hours</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            {eventType === 'lecture' && !allDay && (
              <Field label="Prep before" htmlFor={`${ids}-prep`} hint="Minutes blocked before the lecture">
                <Input id={`${ids}-prep`} type="number" min={0} step={5} placeholder="0" value={prepMinutes || ''} onChange={e => setPrepMinutes(Number(e.target.value))} onBlur={() => setPrepMinutes(nonNegativeMinutes)} />
              </Field>
            )}
          </div>
        </Row>

        {/* Depends on */}
        {allEvents.length > 0 && (
          <Row icon={Icons.link} label="Depends on" active={!!dependsOnId}>
            <div className={styles.dependsGrid}>
              <Field label="Depends on" htmlFor={`${ids}-dep`}>
                <Select id={`${ids}-dep`} value={dependsOnId ?? ''} onChange={e => setDependsOnId(Number(e.target.value) || null)}>
                  <option value="">None</option>
                  {allEvents.map(e => (
                    <option key={e.id} value={e.id}>{e.title} ({e.start_time.slice(0, 10)})</option>
                  ))}
                </Select>
              </Field>
              {dependsOnId && (
                <Field label="Offset (min)" htmlFor={`${ids}-offset`} hint="After the parent ends (+) or before it starts (−)">
                  <Input id={`${ids}-offset`} type="number" value={dependsOffset} onChange={e => setDependsOffset(Number(e.target.value))} />
                </Field>
              )}
            </div>
          </Row>
        )}

        {/* Checklist */}
        <Row icon={Icons.tasks} label="Checklist" active={checklist.length > 0}>
          <div className={styles.rowHead}>
            <span className={styles.rowLabel}>Checklist</span>
            {checklist.length > 0 && (
              <span className={styles.count}>{checklist.filter(c => c.done).length}/{checklist.length}</span>
            )}
          </div>
          {checklist.map((item, idx) => (
            <div key={idx} className={styles.checkRow}>
              <Checkbox round checked={item.done} onChange={() => toggleChecklistItem(idx)} aria-label={item.text ? `Done: ${item.text}` : 'Done'} />
              <input
                className={[styles.checkText, item.done ? styles.checkTextDone : ''].join(' ')}
                value={item.text}
                onChange={e => updateChecklistText(idx, e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); addChecklistItem(); } }}
                placeholder="Checklist item"
                aria-label={`Checklist item ${idx + 1}`}
              />
              <IconButton icon={Icons.x} label="Remove item" size="sm" className={styles.checkRemove} onClick={() => removeChecklistItem(idx)} />
            </div>
          ))}
          <div>
            <Button variant="subtle" size="sm" icon={Icons.plus} onClick={addChecklistItem}>Add item</Button>
          </div>
        </Row>

        {/* Notes */}
        <Row icon={Icons.doc} label="Notes">
          <Field label="Notes" htmlFor={`${ids}-notes`} hint="Markdown · type @ to mention another event">
            <MentionTextarea id={`${ids}-notes`} value={description} onChange={setDescription} readOnly={isLocked} placeholder="Add notes" />
          </Field>
        </Row>

        {/* Conflict verdict + alternatives */}
        {conflictWarning && (
          <div>
            <ModalNotice tone="warning" icon={<Icon d={Icons.warning} size={13} />}>
              {conflictWarning} Save anyway, or pick another time below.
            </ModalNotice>
            {suggestionsOpen && suggestions.length > 0 && (
              <div className={styles.suggestions}>
                <div className={styles.rowLabel}>Suggested alternatives</div>
                {suggestions.map((s, i) => (
                  <SuggestionChip key={i} suggestion={s} onClick={sug => { void applySuggestion(sug); }} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Metadata cluster */}
        {isEdit && (
          <div className={styles.meta}>
            <SourceBadge variant="editor" connectionCalendarId={event?.connection_calendar_id} lastSyncedAt={event?.last_synced_at} />
            {trackedMin != null && (
              <div className={styles.metaRow}>
                <Icon d={Icons.timer} size={13} />
                <span>Tracked {trackedMin} min</span>
              </div>
            )}
            {actualStart && !actualEnd && (
              <div className={styles.metaRow}>
                <Icon d={Icons.timer} size={13} />
                <span>Tracking since {new Date(actualStart).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
              </div>
            )}
            {missedAt && (
              <div className={styles.metaRow}>
                <Badge tone="warning" size="sm" dot>Marked as missed</Badge>
                <span className={styles.metaHint}>Saving clears the mark.</span>
              </div>
            )}
            {isOnTaskBoard && (
              <div className={styles.metaRow}>
                <Badge tone="neutral" size="sm" icon={Icons.tasks}>On task board</Badge>
              </div>
            )}
            {event?.external_uid && !event.connection_calendar_id && (
              <div className={styles.metaRow}>
                <Icon d={Icons.download} size={13} />
                <span>Imported from a calendar file</span>
              </div>
            )}
          </div>
        )}
      </div>

      <ModalFooter
        left={(
          <>
            {isEdit && event && (
              event.is_recurring ? (
                <Menu
                  items={deleteItems}
                  side="top"
                  trigger={({ toggle, ref, open: _open, ...a }) => (
                    <Button ref={ref} variant="danger" icon={Icons.trash} iconRight={Icons.chevronUp} onClick={toggle} {...a}>Delete</Button>
                  )}
                />
              ) : (
                <Button variant="danger" icon={Icons.trash} onClick={() => { void handleDelete(); }}>Delete</Button>
              )
            )}
            {isEdit && !actualStart && (
              <IconButton icon={Icons.play} label="Start tracking" variant="ghost" onClick={() => { void handleClock('in'); }} />
            )}
            {isEdit && actualStart && !actualEnd && (
              <IconButton icon={Icons.stop} label="Stop tracking" variant="ghost" onClick={() => { void handleClock('out'); }} />
            )}
            <Menu
              items={moreItems}
              side="top"
              trigger={({ toggle, ref, open: _open, ...a }) => (
                <IconButton ref={ref} icon={Icons.more} label="More actions" variant="ghost" onClick={toggle} {...a} />
              )}
            />
          </>
        )}
      >
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button
          variant="primary"
          onClick={() => { void handleSubmit(); }}
          disabled={cannotSave}
          loading={saving}
          kbd={modLabel({ key: 'Enter', meta: true })}
          title={endInvalid ? 'End must be after start' : undefined}
        >
          {needsConfirm ? 'Save anyway' : isEdit ? 'Save changes' : 'Create event'}
        </Button>
      </ModalFooter>
    </ModalShell>
  );
}
