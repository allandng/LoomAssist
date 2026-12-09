// TypeScript interfaces matching the SQLModel tables in backend-api/database/models.py

export interface Calendar {
  id: number;
  name: string;
  description: string;
  color: string; // hex, default '#6366f1'
  // Future-features 3A: course timeline metadata
  is_course?: boolean;
  course_code?: string | null;
  term_start?: string | null;  // ISO date
  term_end?:   string | null;  // ISO date
}

// As GET /events/ sends it: a field that was never set arrives as null, and
// PUT and POST accept null for it.
export interface Event {
  id: number;
  title: string;
  start_time: string;       // ISO datetime
  end_time: string;         // ISO datetime
  calendar_id: number;
  is_recurring: boolean;
  recurrence_days: string | null;  // comma-sep day nums e.g. "1,3"
  recurrence_end: string | null;   // ISO date
  description: string | null;
  unique_description: string | null; // per-occurrence override
  reminder_minutes: number | null;
  external_uid: string | null;     // duplicate prevention (ICS imports)
  timezone: string | null;         // default 'local'
  is_all_day: boolean;
  skipped_dates: string | null;    // comma-sep YYYY-MM-DD exceptions
  per_day_times: string | null;    // JSON {"1":{"start":"09:00","end":"17:00"}, ...}
  checklist: string | null;        // JSON [{"text":"...","done":false}, ...]
  actual_start?: string | null;
  actual_end?:   string | null;
  location?: string | null;
  travel_time_minutes?: number | null;
  event_type?: 'lecture' | 'lab' | 'office_hours' | 'other' | null;
  prep_minutes?: number | null;
  reminder_source?: 'user' | 'inferred' | 'none' | null;
  depends_on_event_id?: number | null;
  depends_offset_minutes?: number | null;
  // Phase v3.0 cloud-sync provenance (null = local-only event)
  connection_calendar_id?: string | null;
  external_id?: string | null;
  external_etag?: string | null;
  last_synced_at?: string | null;
  // "Missed" opt-in marker — ISO timestamp set when the user marks the event
  // as missed via the EventEditorModal footer. Auto-cleared on a normal save.
  missed_at?: string | null;
}

export interface EventTemplate {
  id: number;
  name: string;
  title: string;
  description: string | null;
  duration_minutes: number; // default 60
  is_recurring: boolean;
  recurrence_days: string | null;
  calendar_id: number | null;
}

export interface Task {
  id: number;
  event_id: number;   // no FK (avoids cascade on event delete)
  is_complete: boolean;
  note: string;
  added_at: string;   // ISO datetime
  status: 'backlog' | 'doing' | 'done';
  priority: 'high' | 'med' | 'low';
  due_date: string;   // ISO date, nullable
  estimated_minutes?: number | null;
  deadline?: string | null;
  // Future-features 3C: grade tracker
  grade?:  number | null;
  weight?: number | null;
}

// Future-features 4A: habits
export interface Habit {
  id: number;
  name: string;
  color: string;
  target_per_week: number;
  created_at: string;
}

export interface HabitEntry {
  id: number;
  habit_id: number;
  date: string;   // YYYY-MM-DD
  count: number;
}

// Future-features 4C: task templates
export interface TaskTemplate {
  id: number;
  name: string;
  title: string;
  description: string | null;
  default_priority: 'high' | 'med' | 'low';
  recurrence_days: string | null;
  calendar_id: number | null;
  created_at: string;
}

export interface JournalEntry {
  id: number;
  date: string;       // YYYY-MM-DD
  transcript: string;
  audio_path: string | null;
  mood: 'great' | 'ok' | 'rough' | null;
  created_at: string;
  event_id: number | null;
}

/** PUT /journal/{id}: omitted fields are untouched, `mood: null` and `event_id: null` clear. */
export type JournalEntryPatch = Partial<Pick<JournalEntry, 'transcript' | 'mood' | 'event_id' | 'date'>>;

export interface JournalTranscript {
  text: string;
  duration_seconds: number | null;
}

export interface Subscription {
  id: number;
  name: string;
  url: string;
  timeline_id: number;
  refresh_minutes: number;
  last_synced: string | null;
  last_error: string | null;
  enabled: boolean;
}

export interface GradeWeight {
  name: string;
  weight: number;
}

export interface Course {
  id: number;
  name: string;
  code: string | null;
  instructor: string | null;
  syllabus_path: string | null;
  timeline_id: number | null;
  grade_weights: string;  // JSON GradeWeight[]
  color: string;
}

export interface Assignment {
  id: number;
  course_id: number;
  title: string;
  due_date: string;
  weight_category: string | null;
  score: number | null;
  max_score: number | null;
  event_id: number | null;
}

export interface AutopilotProposal {
  task_id: number;
  task_title: string;
  start: string;
  end: string;
  rationale: string;
}

export interface AutopilotOverflow {
  task_id: number;
  task_title: string;
  reason: string;
}

export interface DurationStat {
  id: number;
  title: string;
  calendar_id: number;
  planned_minutes: number;
  actual_minutes: number;
  delta_minutes: number;
}

export interface WeeklyReviewResult {
  summary: string;
  past_count: number;
  upcoming_count: number;
}

export interface StudyBlockPreview {
  title: string;
  start_time: string;
  end_time: string;
  description: string;
  calendar_id: number;
  assignment_id?: number | null;
}

export interface StudyBlockRequest {
  subject: string;
  deadline_date: string;
  calendar_id: number;
  num_sessions?: number;
  session_duration_minutes?: number;
  preferred_hour?: number;
  skip_weekends?: boolean;
  assignment_id?: number | null;
}

export interface ProcrastinationWarning {
  assignment_id: number;
  title: string;
  course_name: string;
  due_date: string;
  days_until: number;
  message: string;
}

export interface AvailabilityRequest {
  id: number;
  token: string;
  sender_name: string;
  duration_minutes: number; // default 60
  slots: string;           // JSON [{"date":"YYYY-MM-DD","start":"HH:MM","end":"HH:MM"}, ...]
  status: 'pending' | 'confirmed' | 'amended' | 'declined';
  confirmed_slot: string;  // JSON object, null until confirmed
  amendment_slot: string;  // JSON object, null until proposed
  receiver_name: string;
  created_at: string;      // ISO datetime
  expires_at: string;      // ISO datetime
}

// ---- Payload types for create/update calls ----

export type EventCreate = Omit<Event, 'id'>;
export type EventUpdate = Partial<EventCreate>;

export type CalendarCreate = Omit<Calendar, 'id'>;
export type CalendarUpdate = Partial<CalendarCreate>;

export type TaskCreate = Omit<Task, 'id' | 'added_at'>;
export type TaskUpdate = Partial<TaskCreate>;

export type TemplateCreate = Omit<EventTemplate, 'id'>;

export interface AvailabilityCreate {
  sender_name: string;
  duration_minutes: number;
  slots: Array<{ date: string; start: string; end: string }>;
}

export interface SkipDatePayload {
  date: string; // YYYY-MM-DD
}

export interface AmendmentResponse {
  action: 'accept' | 'decline' | 'counter';
  counter_slot?: { date: string; start: string; end: string };
}

export interface ChecklistItem {
  text: string;
  done: boolean;
}

export interface PerDayTime {
  start: string; // HH:MM
  end: string;   // HH:MM
}

export type WellnessWarningKind = 'exam_cluster' | 'over_scheduled' | 'other';

export interface WellnessWarning {
  message: string;
  kind: WellnessWarningKind;
  context?: Record<string, unknown>;
}

export interface WellnessAnalysis {
  warnings: WellnessWarning[];
}

export interface LogEntry {
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
  context?: Record<string, unknown>;
}

export interface CrashFlag {
  crashed: boolean;
  crash_file?: string;
}

export interface ImportResult {
  events_added: number;
  events_skipped: number;
  event_ids: number[];
}

export interface FreeSlot {
  start: string; // ISO datetime
  end: string;   // ISO datetime
}

export interface SyllabusEvent {
  title: string;
  date: string;      // YYYY-MM-DD
  start_time?: string;
  end_time?: string;
  calendar_id?: number;
}

export interface TimeBlockDef {
  title: string;
  day_of_week: number;  // 1=Mon … 7=Sun
  start_time: string;   // "HH:MM"
  end_time: string;
  calendar_id: number;
}

export interface TimeBlockTemplate {
  id: number;
  name: string;
  description: string;
  created_at: string;
  blocks_json: string;  // JSON string — parse to TimeBlockDef[]
}

export interface SemanticSearchResult {
  event: Event;
  score: number;
}

export interface ConflictSuggestion {
  start: string;
  end: string;
  rationale: string;
}

export interface InboxItem {
  id: number;
  text: string;
  created_at: string;
  proposed_start: string | null;
  proposed_duration: number | null;
  scheduled_event_id: number | null;
  archived: boolean;
}

export interface InboxProposal {
  proposed_start: string | null;
  proposed_duration: number | null;
  rationale: string;
  /** 'ai' when the local model chose the slot, 'fallback' for the first free slot. Absent from older backends. */
  source?: 'ai' | 'fallback';
}

// Phase 14: LAN Sync
export interface Peer {
  id: number;
  name: string;
  cert_fingerprint: string;
  last_seen: string | null;
  created_at: string;
}

export interface DiscoveredPeer {
  name: string;
  host: string;
  port: number;
  fingerprint: string;
}

export interface PairStartResult {
  host: string;
  port: number;
  cert_fingerprint: string;
  code: string;
  expires: string;
}

// ─── Backend cross-platform pass (appended; see backend report) ─────────────

/** Peer rows now carry the paired device's network address (nullable until
 *  learned at pairing time or via mDNS). Superset of `Peer`. */
export interface PeerWithAddress extends Peer {
  host: string | null;
  port: number | null;
}

/** Response of POST /intent/apply with action "cancel_event" (soft delete). */
export interface CancelEventResult {
  status: 'deleted';
  soft: true;
  event_id: number;
  event: Event;
  restore: { method: 'POST'; path: string };
}

/** A local<->remote calendar pair (ConnectionCalendar row) as returned by
 *  GET /connections/{id}/subscriptions and GET /connections/{id}/calendars?subscribed=true.
 *  Canonical columns mirror backend ConnectionCalendarRead; the alias keys carry the
 *  same values under the names the Settings UI used earlier. */
export interface ConnectionCalendar {
  id: string;
  connection_id: string;
  local_calendar_id: number;
  remote_calendar_id: string;
  remote_display_name: string;
  remote_color?: string | null;
  sync_direction: 'both' | 'pull' | 'push';
  sync_token: string | null;
  caldav_ctag: string | null;
  last_full_sync_at: string | null;
  created_at: string;
  enabled?: boolean;
  // aliases (same values)
  remote_id?: string;
  name?: string;
  color?: string | null;
  timeline_id?: number;
  calendar_id?: number;
  last_synced_at?: string | null;
}
