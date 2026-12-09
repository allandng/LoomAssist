import type {
  Event, EventCreate, EventUpdate,
  Calendar, CalendarCreate, CalendarUpdate,
  Task, TaskCreate, TaskUpdate,
  EventTemplate, TemplateCreate,
  AvailabilityRequest, AvailabilityCreate, AmendmentResponse,
  SkipDatePayload,
  LogEntry, CrashFlag,
  ImportResult, SyllabusEvent,
  WellnessAnalysis,
  FreeSlot,
  DurationStat,
  WeeklyReviewResult,
  StudyBlockPreview,
  StudyBlockRequest,
  TimeBlockTemplate,
  TimeBlockDef,
  InboxItem,
  ProcrastinationWarning,
} from './types';
import { toNaiveLocalISO } from './lib/time';

const BASE = 'http://localhost:8000';

/** Event times and scheduling windows go out as naive local ISO (see toNaiveLocalISO). Absent fields stay absent. */
function naiveTimes<T extends Partial<Record<K, string | null>>, K extends string>(obj: T, ...keys: K[]): T {
  const out = { ...obj };
  for (const k of keys) {
    const v = out[k];
    if (typeof v === 'string') out[k] = toNaiveLocalISO(v) as T[K];
  }
  return out;
}

/** A non-2xx response. `code` is the backend's `error.code` (top level or under `detail`), null when the body has none. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(message: string, status: number, code: string | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

type ErrorBody = { error?: { code?: unknown; detail?: unknown }; detail?: { error?: { code?: unknown; detail?: unknown } } } | null;

function errorCode(body: ErrorBody): string | null {
  const code = body?.error?.code ?? body?.detail?.error?.code;
  return typeof code === 'string' ? code : null;
}

async function readErrorBody(res: Response): Promise<ErrorBody> {
  return res.json().catch(() => null);
}

async function apiError(res: Response, message: string): Promise<ApiError> {
  return new ApiError(message, res.status, errorCode(await readErrorBody(res)));
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw await apiError(res, `${method} ${path} → ${res.status}`);
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ---- Events ----

export interface ConflictInfo { id: number; title: string; conflict_type?: 'event' | 'travel' }

const EVENTS_PAGE = 500;

/** Every live event. GET /events/ returns 100 rows unless asked, so page until a short page. */
export async function listEvents(): Promise<Event[]> {
  const all: Event[] = [];
  for (;;) {
    const page = await req<Event[]>('GET', `/events/?skip=${all.length}&limit=${EVENTS_PAGE}`);
    all.push(...page);
    if (page.length < EVENTS_PAGE) return all;
  }
}

export const createEvent = (
  payload: EventCreate,
): Promise<{ event: Event; conflicts: ConflictInfo[] }> =>
  req('POST', '/events/', naiveTimes(payload, 'start_time', 'end_time'));

export const updateEvent = (
  id: number,
  payload: EventUpdate,
): Promise<{ event: Event; conflicts: ConflictInfo[]; dependents?: ConflictInfo[] }> =>
  req('PUT', `/events/${id}`, naiveTimes(payload, 'start_time', 'end_time'));

export const cascadeDependents = (id: number): Promise<{ updated: Event[] }> =>
  req('POST', `/events/${id}/cascade-dependents`);

// WS5 #3 — honest conflict flow: dry-run the conflict check BEFORE writing so the
// editor can warn-then-save (one write) instead of the old save-then-warn double write.
export const checkConflicts = (payload: {
  start_time: string;
  end_time: string;
  calendar_id: number;
  exclude_event_id?: number | null;
}): Promise<{ conflicts: ConflictInfo[] }> =>
  req('POST', '/events/check-conflicts', naiveTimes(payload, 'start_time', 'end_time'));

export const deleteEvent = (id: number): Promise<void> =>
  req('DELETE', `/events/${id}`);

export const skipEventDate = (id: number, payload: SkipDatePayload): Promise<Event> =>
  req('POST', `/events/${id}/skip-date`, payload);

export const unskipEventDate = (id: number, payload: SkipDatePayload): Promise<Event> =>
  req('DELETE', `/events/${id}/skip-date`, payload);

export const clockEvent = (id: number, action: 'in' | 'out'): Promise<Event> =>
  req('PATCH', `/events/${id}/clock`, { action });

export const getDurationStats = (): Promise<{ entries: DurationStat[] }> =>
  req('GET', '/stats/duration');

export const getWeeklyReview = (weekStart: string): Promise<WeeklyReviewResult> =>
  req('POST', '/ai/weekly-review', { week_start: weekStart });

export interface CachedWeeklyReview {
  id: number;
  week_start: string;
  markdown: string;
  metrics: Record<string, unknown>;
  generated_at: string;
}

export const getCachedWeeklyReview = async (weekStart: string): Promise<CachedWeeklyReview | null> => {
  const res = await fetch(`${BASE}/reviews/weekly?week_start=${encodeURIComponent(weekStart)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw await apiError(res, `GET /reviews/weekly → ${res.status}`);
  return res.json();
};

export const generateWeeklyReview = (weekStart?: string): Promise<CachedWeeklyReview> =>
  req('POST', '/reviews/weekly', { week_start: weekStart ?? null });

export const inferReminder = (
  title: string,
  description: string | null,
): Promise<{ minutes: number; rationale: string }> =>
  req('POST', '/ai/infer-reminder', { title, description });

export const semanticSearch = (
  q: string,
  k = 10,
): Promise<{ results: import('./types').SemanticSearchResult[] }> =>
  req('GET', `/search/semantic?q=${encodeURIComponent(q)}&k=${k}`);

export const reindexSearch = (): Promise<{ reindexed: number }> =>
  req('POST', '/search/reindex');

export const resolveConflict = (payload: {
  event: { title: string; start_time: string; end_time: string; calendar_id: number };
  conflicts: Array<{ id: number; title: string }>;
  working_hours_start?: number;
  working_hours_end?: number;
}): Promise<{ suggestions: import('./types').ConflictSuggestion[] }> =>
  req('POST', '/schedule/resolve-conflict', { ...payload, event: naiveTimes(payload.event, 'start_time', 'end_time') });

// ---- Calendars (Timelines) ----

export const listCalendars = (): Promise<Calendar[]> =>
  req('GET', '/calendars/');

export const createCalendar = (payload: CalendarCreate): Promise<Calendar> =>
  req('POST', '/calendars/', payload);

export const updateCalendar = (id: number, payload: CalendarUpdate): Promise<Calendar> =>
  req('PUT', `/calendars/${id}`, payload);

export const deleteCalendar = (id: number): Promise<void> =>
  req('DELETE', `/calendars/${id}`);

// ---- Tasks ----

export const listTasks = (): Promise<Task[]> =>
  req('GET', '/tasks/');

export const createTask = (payload: TaskCreate): Promise<Task> =>
  req('POST', '/tasks/', payload);

export const updateTask = (id: number, payload: TaskUpdate): Promise<Task> =>
  req('PUT', `/tasks/${id}`, payload);

export const deleteTask = (id: number): Promise<void> =>
  req('DELETE', `/tasks/${id}`);

// ---- Templates ----

export const listTemplates = (): Promise<EventTemplate[]> =>
  req('GET', '/templates/');

export const createTemplate = (payload: TemplateCreate): Promise<EventTemplate> =>
  req('POST', '/templates/', payload);

export const deleteTemplate = (id: number): Promise<void> =>
  req('DELETE', `/templates/${id}`);

// ---- Time Block Templates ----

export const listTimeBlockTemplates = (): Promise<TimeBlockTemplate[]> =>
  req('GET', '/templates/time-blocks');

export const createTimeBlockTemplate = (
  name: string,
  description: string,
  blocks: TimeBlockDef[],
): Promise<TimeBlockTemplate> =>
  req('POST', '/templates/time-blocks', { name, description, blocks });

export const deleteTimeBlockTemplate = (id: number): Promise<void> =>
  req('DELETE', `/templates/time-blocks/${id}`);

export const applyTimeBlockTemplate = (
  tplId: number,
  weekMondayDate: string,
): Promise<{ applied_count: number; events: Event[] }> =>
  req('POST', `/templates/time-blocks/${tplId}/apply`, { week_monday_date: weekMondayDate });

// ---- Availability ----

export const createAvailability = (
  payload: AvailabilityCreate,
): Promise<{ token: string; share_url: string }> =>
  req('POST', '/availability', payload);

export const getAvailability = (token: string): Promise<AvailabilityRequest> =>
  req('GET', `/availability/${token}`);

export const confirmAvailability = (
  token: string,
  payload: { slot: { date: string; start: string; end: string } },
): Promise<AvailabilityRequest> =>
  req('POST', `/availability/${token}/confirm`, payload);

export const amendAvailability = (
  token: string,
  payload: { slot: { date: string; start: string; end: string } },
): Promise<AvailabilityRequest> =>
  req('POST', `/availability/${token}/amend`, payload);

export const respondAmendment = (
  token: string,
  payload: AmendmentResponse,
): Promise<AvailabilityRequest> =>
  req('POST', `/availability/${token}/respond-amendment`, payload);

// ---- Import / Export ----

export async function importICS(
  file: File,
  calendarId: number,
): Promise<ImportResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('calendar_id', String(calendarId));
  const res = await fetch(`${BASE}/integrations/import-ics-file/`, { method: 'POST', body: form });
  if (!res.ok) throw await apiError(res, `import-ics → ${res.status}`);
  return res.json();
}

export const exportTimelines = (): Promise<Blob> =>
  fetch(`${BASE}/export/timelines/`).then(r => r.blob());

export async function extractSyllabus(file: File): Promise<SyllabusEvent[]> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${BASE}/documents/extract-syllabus/`, { method: 'POST', body: form });
  if (!res.ok) throw await apiError(res, `extract-syllabus → ${res.status}`);
  const data = await res.json();
  return data.events ?? data;
}

export const saveApprovedEvents = (
  events: SyllabusEvent[],
  course_id?: number,
): Promise<{ created: number; event_ids: number[] }> =>
  req('POST', '/documents/save-approved-events/', {
    events: events.map(e => naiveTimes(e, 'start_time', 'end_time')),
    course_id: course_id ?? null,
  });

// ---- Smart Scheduling ----

export const findFreeSlots = (payload: {
  window_start: string;
  window_end: string;
  duration_minutes?: number;
  working_hours_start?: number;
  working_hours_end?: number;
}): Promise<{ slots: FreeSlot[]; duration_minutes: number }> =>
  req('POST', '/schedule/find-free', naiveTimes(payload, 'window_start', 'window_end'));

// ---- Missed events ----

export const getMissedEvents = (): Promise<{ items: Event[]; truncated: boolean }> =>
  req('GET', '/events/missed');

// ---- Natural Language Datetime Parser ----

export const parseDateTime = (
  input: string,
): Promise<{ iso: string; display: string }> =>
  req('POST', '/parse/datetime', { input });

// ---- AI / Voice ----

export async function transcribeAudio(blob: Blob): Promise<{ text: string; event?: Partial<EventCreate> }> {
  const form = new FormData();
  form.append('audio', blob, 'recording.webm');
  const res = await fetch(`${BASE}/transcribe`, { method: 'POST', body: form });
  if (!res.ok) throw await apiError(res, `transcribe → ${res.status}`);
  return res.json();
}

export const parseIntent = (
  text: string,
): Promise<{ status: string; result: Record<string, unknown>; intent: Record<string, unknown> }> =>
  req('POST', '/intent', { text });

export const applyVoiceIntent = (payload: {
  action: string;
  event_id: number;
  proposed_change: Record<string, unknown>;
}): Promise<{ status: string; event?: Record<string, unknown> }> =>
  req('POST', '/intent/apply', payload);

// ---- Analytics ----

export const analyzeSchedule = (
  events: Array<{ id?: number; title: string; start_time: string; end_time: string }>
): Promise<WellnessAnalysis> =>
  req('POST', '/schedule/analyze', { events: events.map(e => naiveTimes(e, 'start_time', 'end_time')) });

export const detectExamClusters = (
  events: Array<{ id?: number; title: string; start_time: string; end_time: string }>
): Promise<WellnessAnalysis> =>
  req('POST', '/schedule/detect-clusters', { events: events.map(e => naiveTimes(e, 'start_time', 'end_time')) });

export const getProcrastinationRadar = (): Promise<{ warnings: ProcrastinationWarning[] }> =>
  req('GET', '/schedule/procrastination-radar');

// ---- Logging ----

export const sendLog = (entry: LogEntry): Promise<void> =>
  req('POST', '/api/logs', entry);

export const getCrashFlag = (): Promise<CrashFlag> =>
  req('GET', '/api/logs/crash-flag');

export const exportLogs = (): Promise<string> =>
  fetch(`${BASE}/api/logs/export`).then(r => r.text());

export const clearLogs = (): Promise<void> =>
  req('DELETE', '/api/logs');

// ---- Admin ----

/** GET /admin/backup — the raw SQLite file as a Blob (Content-Disposition: attachment). */
export async function backupDatabase(): Promise<Blob> {
  const res = await fetch(`${BASE}/admin/backup`);
  if (!res.ok) {
    const err = await readErrorBody(res);
    throw new ApiError(String(err?.detail?.error?.detail ?? err?.error?.detail ?? `Backup failed (${res.status})`), res.status, errorCode(err));
  }
  return res.blob();
}

/** POST /admin/restore — multipart upload; the backend expects the part named `file`. */
export async function restoreDatabase(file: File): Promise<{ status: string; message: string }> {
  const form = new FormData();
  form.append('file', file, file.name);
  const res = await fetch(`${BASE}/admin/restore`, { method: 'POST', body: form });
  if (!res.ok) {
    const err = await readErrorBody(res);
    throw new ApiError(String(err?.detail?.error?.detail ?? err?.error?.detail ?? `Restore failed (${res.status})`), res.status, errorCode(err));
  }
  return res.json();
}

// ---- Study Block Auto-Generator ----

export const getStudyBlockPreview = (body: StudyBlockRequest): Promise<StudyBlockPreview[]> =>
  req('POST', '/study/generate-preview', body);

export const confirmStudyBlocks = (blocks: StudyBlockPreview[]): Promise<{ created_count: number; events: Event[] }> =>
  req('POST', '/study/confirm-blocks', blocks.map(b => naiveTimes(b, 'start_time', 'end_time')));

// ---- Inbox (Phase 4) ----

export const listInbox = (): Promise<InboxItem[]> =>
  req('GET', '/inbox');

export const createInboxItem = (text: string): Promise<InboxItem> =>
  req('POST', '/inbox', { text });

export const proposeInboxItem = (id: number): Promise<import('./types').InboxProposal> =>
  req('POST', `/inbox/${id}/propose`);

export const scheduleInboxItem = (
  id: number,
  start: string,
  end: string,
  calendar_id: number,
): Promise<InboxItem> =>
  req('POST', `/inbox/${id}/schedule`, { start: toNaiveLocalISO(start), end: toNaiveLocalISO(end), calendar_id });

export const deleteInboxItem = (id: number): Promise<InboxItem> =>
  req('DELETE', `/inbox/${id}`);

// ---- Autopilot (Phase 7) ----

// ---- Journal (Phase 12) ----

export async function createJournalEntry(
  audioBlob: Blob | null,
  date?: string,
  mood?: string | null,
  saveAudio?: boolean,
): Promise<import('./types').JournalEntry> {
  const form = new FormData();
  if (audioBlob) form.append('audio', audioBlob, 'journal.webm');
  if (date) form.append('date', date);
  if (mood) form.append('mood', mood);
  form.append('save_audio', saveAudio ? 'true' : 'false');
  const res = await fetch(`${BASE}/journal`, { method: 'POST', body: form });
  if (!res.ok) throw await apiError(res, `journal → ${res.status}`);
  return res.json();
}

export const createJournalText = (
  text: string,
  opts?: { event_id?: number; date?: string; mood?: 'great' | 'ok' | 'rough' | null },
): Promise<import('./types').JournalEntry> =>
  req('POST', '/journal/text', {
    text,
    event_id: opts?.event_id,
    date: opts?.date,
    mood: opts?.mood,
  });

export const listJournal = (from?: string, to?: string): Promise<import('./types').JournalEntry[]> => {
  const params = new URLSearchParams();
  if (from) params.set('from_date', from);
  if (to)   params.set('to_date', to);
  const qs = params.toString();
  return req('GET', `/journal${qs ? '?' + qs : ''}`);
};

export const deleteJournalEntry = (id: number): Promise<void> =>
  req('DELETE', `/journal/${id}`);

/** Whisper only: returns the transcript and writes nothing, so the user can review it before saving. */
export async function transcribeJournal(blob: Blob): Promise<import('./types').JournalTranscript> {
  const form = new FormData();
  form.append('audio', blob, 'journal.webm');
  const res = await fetch(`${BASE}/journal/transcribe`, { method: 'POST', body: form });
  if (!res.ok) throw await apiError(res, `POST /journal/transcribe → ${res.status}`);
  return res.json();
}

export const updateJournalEntry = (
  id: number,
  patch: import('./types').JournalEntryPatch,
): Promise<import('./types').JournalEntry> =>
  req('PUT', `/journal/${id}`, patch);

// ---- Subscriptions (Phase 9) ----

export const listSubscriptions = (): Promise<import('./types').Subscription[]> =>
  req('GET', '/subscriptions');

export const createSubscription = (payload: Omit<import('./types').Subscription, 'id' | 'last_synced' | 'last_error'>): Promise<import('./types').Subscription> =>
  req('POST', '/subscriptions', payload);

export const updateSubscription = (id: number, payload: Omit<import('./types').Subscription, 'id' | 'last_synced' | 'last_error'>): Promise<import('./types').Subscription> =>
  req('PUT', `/subscriptions/${id}`, payload);

export const deleteSubscription = (id: number): Promise<void> =>
  req('DELETE', `/subscriptions/${id}`);

export const refreshSubscription = (id: number): Promise<import('./types').Subscription> =>
  req('POST', `/subscriptions/${id}/refresh`);

// ---- Courses + Assignments (Phase 8) ----

export const listCourses = (): Promise<import('./types').Course[]> =>
  req('GET', '/courses');

export const createCourse = (payload: Omit<import('./types').Course, 'id'>): Promise<import('./types').Course> =>
  req('POST', '/courses', payload);

export const updateCourse = (id: number, payload: Omit<import('./types').Course, 'id'>): Promise<import('./types').Course> =>
  req('PUT', `/courses/${id}`, payload);

export const deleteCourse = (id: number): Promise<void> =>
  req('DELETE', `/courses/${id}`);

export const listAssignments = (
  filter?: { course_id?: number; event_id?: number },
): Promise<import('./types').Assignment[]> => {
  const params = new URLSearchParams();
  if (filter?.course_id !== undefined) params.set('course_id', String(filter.course_id));
  if (filter?.event_id !== undefined) params.set('event_id', String(filter.event_id));
  const qs = params.toString();
  return req('GET', qs ? `/assignments?${qs}` : '/assignments');
};

export const createAssignment = (payload: Omit<import('./types').Assignment, 'id'>): Promise<import('./types').Assignment> =>
  req('POST', '/assignments', payload);

export const updateAssignment = (id: number, payload: Partial<import('./types').Assignment>): Promise<import('./types').Assignment> =>
  req('PUT', `/assignments/${id}`, payload);

export const deleteAssignment = (id: number): Promise<void> =>
  req('DELETE', `/assignments/${id}`);

export const getCourseGrade = (courseId: number): Promise<{ grade: number | null; breakdown: Record<string, number | null> }> =>
  req('GET', `/courses/${courseId}/grade`);

export const runAutopilot = (payload: {
  window_start: string;
  window_end: string;
  working_hours_start?: number;
  working_hours_end?: number;
}): Promise<{
  proposals: import('./types').AutopilotProposal[];
  overflow: import('./types').AutopilotOverflow[];
}> =>
  req('POST', '/schedule/autopilot', naiveTimes(payload, 'window_start', 'window_end'));

// ── Phase 13: Encrypted Local Backup ──────────────────────────────────────

export async function exportBackup(passphrase: string, includeAudio = false): Promise<Blob> {
  const resp = await fetch('http://localhost:8000/backup/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passphrase, include_audio: includeAudio }),
  });
  if (!resp.ok) {
    const err = await readErrorBody(resp);
    throw new ApiError(String(err?.error?.detail ?? 'Export failed'), resp.status, errorCode(err));
  }
  return resp.blob();
}

export async function importBackup(file: File, passphrase: string): Promise<{ success: boolean; message: string }> {
  const form = new FormData();
  form.append('file', file);
  form.append('passphrase', passphrase);
  const resp = await fetch('http://localhost:8000/backup/import', { method: 'POST', body: form });
  if (!resp.ok) {
    const err = await readErrorBody(resp);
    throw new ApiError(String(err?.error?.detail ?? 'Import failed'), resp.status, errorCode(err));
  }
  return resp.json();
}

// ── Phase 14: LAN Sync ────────────────────────────────────────────────────

export const pairStart = (): Promise<import('./types').PairStartResult> =>
  req('POST', '/pair/start');

export const pairComplete = (code: string, peerName: string, peerCertFingerprint: string): Promise<import('./types').Peer> =>
  req('POST', '/pair/complete', { code, peer_name: peerName, peer_cert_fingerprint: peerCertFingerprint });

export const listPeers = (): Promise<import('./types').Peer[]> =>
  req('GET', '/pair/peers');

export const deletePeer = (id: number): Promise<void> =>
  req('DELETE', `/pair/peers/${id}`);

export const getDiscoveredPeers = (): Promise<{ peers: import('./types').DiscoveredPeer[] }> =>
  req('GET', '/discovery/peers');

export const syncNow = (peerId: number): Promise<{ ok: boolean; peer_id: number }> =>
  req('POST', `/sync/now/${peerId}`);

// ── Phase v3.0: Cloud Identity (Supabase Auth, identity-only) ─────────────

export interface Account {
  id: string;
  supabase_user_id: string;
  email: string;
  display_name: string | null;
  auth_provider: string;
  created_at: string;
  last_login_at: string | null;
}

export const getMe = async (): Promise<Account | null> => {
  const res = await fetch(`${BASE}/auth/me`);
  if (res.status === 204) return null;
  if (!res.ok) throw await apiError(res, `GET /auth/me → ${res.status}`);
  return res.json();
};

export const startOAuth = (provider: 'google' | 'apple' | 'microsoft'): Promise<{ auth_url: string }> =>
  req('POST', `/auth/oauth/${provider}/start`);

export const completeOAuth = (
  access_token: string,
  refresh_token: string | null,
  provider: string,
): Promise<Account> =>
  req('POST', '/auth/oauth/complete', { access_token, refresh_token, provider });

export const emailSignup = (email: string, password: string): Promise<Account> =>
  req('POST', '/auth/email/signup', { email, password });

export const emailLogin = (email: string, password: string): Promise<Account> =>
  req('POST', '/auth/email/login', { email, password });

export const emailReset = (email: string): Promise<{ ok: boolean }> =>
  req('POST', '/auth/email/reset', { email });

export const updateMe = (display_name: string): Promise<Account> =>
  req('PATCH', '/auth/me', { display_name });

export const logout = (): Promise<{ ok: boolean }> =>
  req('POST', '/auth/logout');

// ── Phase v3.0: Cloud Sync — Connections + Sync + Sync Review ─────────────

export type ConnectionKind = 'google' | 'caldav_icloud' | 'caldav_generic';
export type ConnectionStatus = 'connected' | 'paused' | 'auth_expired' | 'error';

export interface Connection {
  id: string;
  kind: ConnectionKind;
  display_name: string;
  account_email: string;
  caldav_base_url: string | null;
  status: ConnectionStatus;
  last_synced_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface RemoteCalendar {
  id: string;
  display_name: string;
  color: string | null;
}

export interface ConnectionCalendar {
  id: string;
  connection_id: string;
  local_calendar_id: number;
  remote_calendar_id: string;
  remote_display_name: string;
  sync_direction: 'both' | 'pull' | 'push';
  sync_token: string | null;
  caldav_ctag: string | null;
  last_full_sync_at: string | null;
  created_at: string;
}

export interface SyncStatus {
  connection_id: string;
  status: ConnectionStatus;
  last_synced_at: string | null;
  last_error: string | null;
  pending_review_count: number;
}

export interface ReviewMatchReason {
  field: string;
  similarity: number;
  value_local: string;
  value_incoming: string;
}

export interface SyncReviewItem {
  id: string;
  connection_calendar_id: string;
  connection_display_name: string;
  kind: 'incoming_duplicate' | 'bidirectional_conflict' | 'push_rejected';
  local_event_id: number | null;
  incoming_payload: Record<string, unknown>;
  match_score: number | null;
  match_reasons: ReviewMatchReason[] | null;
  created_at: string;
}

export const listConnections = (): Promise<Connection[]> =>
  req('GET', '/connections');

export const startGoogleConnection = (): Promise<{ auth_url: string }> =>
  req('POST', '/connections/google/start');

export const completeGoogleConnection = (code: string): Promise<Connection> =>
  req('POST', '/connections/google/complete', { code });

export const testCalDAV = (
  base_url: string, username: string, password: string,
): Promise<{ ok: boolean; principal_url?: string; error?: string }> =>
  req('POST', '/connections/caldav/test', { base_url, username, password });

export const createCalDAVConnection = (payload: {
  kind: ConnectionKind;
  base_url: string;
  username: string;
  password: string;
  display_name?: string;
}): Promise<Connection> =>
  req('POST', '/connections/caldav', payload);

export const pushConnectionToken = (connection_id: string, token: string): Promise<{ ok: boolean }> =>
  req('POST', `/connections/${connection_id}/token`, { token });

export const listRemoteCalendars = (connection_id: string): Promise<RemoteCalendar[]> =>
  req('GET', `/connections/${connection_id}/calendars`);

export const subscribeCalendar = (connection_id: string, payload: {
  remote_calendar_id: string;
  remote_display_name: string;
  remote_color?: string | null;
  local_calendar_id?: number | null;
  sync_direction?: 'both' | 'pull' | 'push';
}): Promise<ConnectionCalendar> =>
  req('POST', `/connections/${connection_id}/subscribe`, payload);

export const unsubscribeCalendar = (connection_id: string, cc_id: string): Promise<{ ok: boolean }> =>
  req('DELETE', `/connections/${connection_id}/calendars/${cc_id}`);

export const patchConnectionCalendar = (
  connection_id: string, cc_id: string,
  payload: { sync_direction?: 'both' | 'pull' | 'push'; local_calendar_id?: number },
): Promise<ConnectionCalendar> =>
  req('PATCH', `/connections/${connection_id}/calendars/${cc_id}`, payload);

export const pauseConnection = (connection_id: string): Promise<Connection> =>
  req('POST', `/connections/${connection_id}/pause`);

export const resumeConnection = (connection_id: string): Promise<Connection> =>
  req('POST', `/connections/${connection_id}/resume`);

export interface DisconnectTimelineDecision {
  local_calendar_id: number;
  strategy: 'keep' | 'move' | 'delete';
  move_target_id?: number;
}

export const disconnectConnection = (
  connection_id: string,
  timelines: DisconnectTimelineDecision[] = [],
): Promise<{ ok: boolean }> =>
  req('DELETE', `/connections/${connection_id}`, { timelines });

export const runAllSync = (): Promise<{ started: string[] }> =>
  req('POST', '/sync/run');

export const runOneSync = (connection_id: string): Promise<{ started: string }> =>
  req('POST', `/sync/run/${connection_id}`);

export const getSyncStatus = (): Promise<SyncStatus[]> =>
  req('GET', '/sync/status');

export const listReview = (params?: { connection_id?: string; kind?: string; limit?: number }): Promise<SyncReviewItem[]> => {
  const qs = new URLSearchParams();
  if (params?.connection_id) qs.set('connection_id', params.connection_id);
  if (params?.kind)          qs.set('kind', params.kind);
  if (params?.limit)         qs.set('limit', String(params.limit));
  const s = qs.toString();
  return req('GET', `/sync/review${s ? '?' + s : ''}`);
};

export const getReviewItem = (id: string): Promise<SyncReviewItem> =>
  req('GET', `/sync/review/${id}`);

export const approveReview = (id: string): Promise<{ event_id: number }> =>
  req('POST', `/sync/review/${id}/approve`);

export const mergeReview = (id: string, merged_payload: Record<string, unknown>): Promise<{ event_id: number }> =>
  req('POST', `/sync/review/${id}/merge`, { merged_payload });

export const replaceLocalReview = (id: string): Promise<{ event_id: number }> =>
  req('POST', `/sync/review/${id}/replace-local`);

export const rejectReview = (id: string, remember = false): Promise<{ ok: boolean }> =>
  req('POST', `/sync/review/${id}/reject`, { remember });

export const SYNC_EVENTS_URL = `${BASE}/sync/events`;

// ── Future-features 4A: Habits ────────────────────────────────────────────

export const listHabits = (): Promise<import('./types').Habit[]> =>
  req('GET', '/habits');

export const createHabit = (
  payload: { name: string; color?: string; target_per_week?: number },
): Promise<import('./types').Habit> =>
  req('POST', '/habits', payload);

export const updateHabit = (
  id: number,
  payload: { name?: string; color?: string; target_per_week?: number },
): Promise<import('./types').Habit> =>
  req('PUT', `/habits/${id}`, payload);

export const deleteHabit = (id: number): Promise<void> =>
  req('DELETE', `/habits/${id}`);

export const listHabitEntries = (id: number): Promise<import('./types').HabitEntry[]> =>
  req('GET', `/habits/${id}/entries`);

export const logHabit = (
  id: number,
  date: string,
  count = 1,
): Promise<import('./types').HabitEntry> =>
  req('POST', `/habits/${id}/log`, { date, count });

export const deleteHabitEntry = (habitId: number, entryId: number): Promise<void> =>
  req('DELETE', `/habits/${habitId}/entries/${entryId}`);

// ── Future-features 4C: Task templates ────────────────────────────────────

export const listTaskTemplates = (): Promise<import('./types').TaskTemplate[]> =>
  req('GET', '/task-templates');

export const createTaskTemplate = (
  payload: Omit<import('./types').TaskTemplate, 'id' | 'created_at'>,
): Promise<import('./types').TaskTemplate> =>
  req('POST', '/task-templates', payload);

export const deleteTaskTemplate = (id: number): Promise<void> =>
  req('DELETE', `/task-templates/${id}`);

// ── Future-features 2C: AI briefing ───────────────────────────────────────

export const getBriefing = (): Promise<{ text: string }> =>
  req('POST', '/ai/briefing', {});

// ── Energy Mapping ────────────────────────────────────────────────────────

export interface PomodoroSessionInput {
  completed_at: string;
  duration_minutes: number;
  mode: 'work' | 'short-break' | 'long-break';
  task_id?: number | null;
  task_note?: string | null;
  round_num?: number | null;
}

export interface EnergyMap {
  grid: number[][];                                  // 7×24, rows = Mon..Sun
  total: number;                                     // # of work pomodoros in window
  source: 'pomodoro' | 'events_proxy' | 'mixed';
  last_session_at: string | null;
  weeks: number;
}

// The energy map buckets completed_at by hour, so it must be local wall-clock time.
export const recordPomodoroSession = (s: PomodoroSessionInput): Promise<unknown> =>
  req('POST', '/pomodoro-sessions', naiveTimes(s, 'completed_at'));

export const getEnergyMap = (weeks = 12): Promise<EnergyMap> =>
  req('GET', `/pomodoro-sessions/energy-map?weeks=${weeks}`);

// ── Stage 2 (v3.0): AWS cloud sync ────────────────────────────────────────
// Distinct from /sync/* (v2.2 provider sync) and /auth/* (Supabase identity).

export interface CloudStatus {
  unlocked: boolean;
  email: string | null;
  last_synced_at: string | null;
}

export interface CloudSyncSummary {
  pull: { created: number; updated: number; deleted: number; kept_local: number; skipped: number };
  push: { pushed: number; deleted: number; conflict_lost: number };
  cursor: number;
}

export const getCloudStatus = (): Promise<CloudStatus> =>
  req('GET', '/cloud/status');

export const cloudSignup = (email: string, password: string): Promise<{ status: string }> =>
  req('POST', '/cloud/signup', { email, password });

export const cloudConfirm = (email: string, code: string): Promise<{ status: string }> =>
  req('POST', '/cloud/confirm', { email, code });

export const cloudUnlock = (email: string, password: string): Promise<{ status: string; vault_created: boolean; device_id: string }> =>
  req('POST', '/cloud/unlock', { email, password });

export const cloudLock = (): Promise<{ status: string }> =>
  req('POST', '/cloud/lock');

export const cloudSyncRun = (): Promise<CloudSyncSummary> =>
  req('POST', '/cloud/sync/run', {});

// ── Phase v3.0: subscribed calendars for a connection (Settings → Connections → detail) ──
// GET /connections/{id}/calendars?subscribed=true returns the ConnectionCalendar join
// rows (same payload as /connections/{id}/subscriptions); without the flag the route
// lists the provider's remote calendars — see types.ts `ConnectionCalendar`.

export const listConnectionCalendars = (id: string): Promise<import('./types').ConnectionCalendar[]> =>
  req('GET', `/connections/${id}/calendars?subscribed=true`);

// ---- Inbox (v3 redesign — Scheduled / Archived filters) ----
// GET /inbox currently returns open items only; `include_archived` is the
// query flag the Inbox page asks for so its Scheduled / Archived filters can be
// served. Until the backend honors it the page filters client-side and those
// two tabs stay empty.
export const listInboxAll = (): Promise<InboxItem[]> =>
  req('GET', '/inbox?include_archived=true');

// ---- Timeline export (v3 redesign — calendar panel) ----
// The backend route requires an explicit `calendar_ids` list and a `format`;
// the older `exportTimelines()` above sends neither. This variant exports the
// given timelines as a single .ics blob for a browser download.
export async function exportTimelinesICS(calendarIds: number[]): Promise<Blob> {
  const ids = calendarIds.map(id => String(id)).join(',');
  const res = await fetch(`${BASE}/export/timelines/?calendar_ids=${encodeURIComponent(ids)}&format=ics`);
  if (!res.ok) throw await apiError(res, `export-timelines → ${res.status}`);
  return res.blob();
}

// ---- Inbox (v3 redesign — partial update) ----
// PATCH /inbox/{id}: edit the captured text and/or set `archived`
// (archived=false restores an archived item to the open list).
export const patchInboxItem = (
  id: number,
  patch: { text?: string; archived?: boolean },
): Promise<InboxItem> =>
  req('PATCH', `/inbox/${id}`, patch);

// ---- Journal (v3 redesign — audio playback) ----
// GET /journal/{id}/audio streams the saved recording; used as an <audio> src.
export const journalAudioUrl = (entryId: number): string =>
  `${BASE}/journal/${entryId}/audio`;

// ─── Backend cross-platform pass (appended; routes documented in the backend report) ───

export interface OAuthStatus {
  completed_at: string | null;
  provider: string | null;
  email: string | null;
}

/** Poll after opening the Supabase OAuth URL in the system browser: `completed_at`
 *  flips once GET /auth/oauth/callback has POSTed the tokens to /auth/oauth/complete.
 *  Then call getMe(). The session JSON is in the keychain slot `supabase`. */
export const getOAuthStatus = (): Promise<OAuthStatus> =>
  req('GET', '/auth/oauth/status');

export interface GoogleConnectionStatus {
  completed_at: string | null;
  connection_id: string | null;
  email: string | null;
}

/** Same idea for Google Calendar connections (GET /connections/google/callback). */
export const getGoogleConnectionStatus = (): Promise<GoogleConnectionStatus> =>
  req('GET', '/connections/google/status');

/** ConnectionCalendar rows subscribed under a connection (local pairs). For the
 *  provider's remote list use `listRemoteCalendars`. */
export const listSubscribedCalendars = (connection_id: string): Promise<import('./types').ConnectionCalendar[]> =>
  req('GET', `/connections/${connection_id}/subscriptions`);

/** Undo a voice `cancel_event` (clears the deleted_at tombstone). */
export const restoreEvent = (event_id: number): Promise<{ status: string; restored: boolean; event: Event }> =>
  req('POST', `/events/${event_id}/restore`);

// `journalAudioUrl` and `patchInboxItem` are defined once above (Inbox / Journal sections).

export const updateEventTemplate = (id: number, payload: Partial<TemplateCreate>): Promise<EventTemplate> =>
  req('PUT', `/templates/${id}`, payload);

export const updateTaskTemplate = (
  id: number,
  payload: Partial<Omit<import('./types').TaskTemplate, 'id' | 'created_at'>>,
): Promise<import('./types').TaskTemplate> =>
  req('PUT', `/task-templates/${id}`, payload);

/** Set / correct a paired LAN peer's address; used by /sync/now and auto-sync. */
export const patchPeerAddress = (
  peer_id: number,
  payload: { host?: string; port?: number },
): Promise<import('./types').PeerWithAddress> =>
  req('PATCH', `/pair/peers/${peer_id}`, payload);

export const syncReviewBulk = (
  item_ids: string[],
  action: 'approve' | 'reject',
): Promise<{ resolved: number; skipped: number; event_ids: number[] }> =>
  req('POST', '/sync/review/bulk', { item_ids, action });
