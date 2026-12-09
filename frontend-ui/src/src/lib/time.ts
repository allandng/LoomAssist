/**
 * Shared time formatting.
 *
 *   relativeTime('2026-09-30T10:00:00Z')   → 'just now' | '3m ago' | '2h ago' | 'yesterday' | 'Mar 4'
 *   relativeTime(null, 'Never')             → 'Never'
 *   currentWeekStart() / lastFullWeekStart() → Monday 00:00 local of this week / the last finished week
 *   formatTimeRange(startISO, endISO)       → '9:00–10:30 AM' | '11:30 AM–1:00 PM'
 *   toNaiveLocalISO('2026-09-30T14:00:00Z') → '2026-09-30T10:00:00' (in UTC-4)
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function toDate(v: string | Date): Date {
  return v instanceof Date ? v : new Date(v);
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Compact relative label for a past (or near-future) timestamp.
 * Falls back to a short calendar date once the moment is older than yesterday;
 * the year is appended when it differs from `now`. A missing or unreadable
 * time shows `fallback` ('' unless given, e.g. relativeTime(iso, 'Never')).
 */
export function relativeTime(iso: string | Date | null | undefined, now?: Date): string;
export function relativeTime(iso: string | Date | null | undefined, fallback: string, now?: Date): string;
export function relativeTime(iso: string | Date | null | undefined, fallbackOrNow?: string | Date, nowArg?: Date): string {
  const fallback = typeof fallbackOrNow === 'string' ? fallbackOrNow : '';
  const now = (fallbackOrNow instanceof Date ? fallbackOrNow : nowArg) ?? new Date();
  if (!iso) return fallback;
  const d = toDate(iso);
  const t = d.getTime();
  if (isNaN(t)) return fallback;
  const diff = now.getTime() - t;
  const abs = Math.abs(diff);
  const future = diff < 0;

  if (abs < MINUTE) return 'just now';
  if (abs < HOUR) {
    const m = Math.round(abs / MINUTE);
    return future ? `in ${m}m` : `${m}m ago`;
  }
  if (abs < DAY) {
    const h = Math.round(abs / HOUR);
    return future ? `in ${h}h` : `${h}h ago`;
  }

  const dayDelta = Math.round((startOfDay(now) - startOfDay(d)) / DAY);
  if (dayDelta === 1) return 'yesterday';
  if (dayDelta === -1) return 'tomorrow';

  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString([], opts);
}

function fmtTime(d: Date, withPeriod: boolean): string {
  const s = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (withPeriod) return s;
  // Strip a trailing AM/PM (and the space before it) for the leading half of a range.
  return s.replace(/\s?[AaPp][Mm]\.?$/, '');
}

function period(d: Date): string {
  const m = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).match(/[AaPp][Mm]\.?$/);
  return m ? m[0] : '';
}

/**
 * "9:00–10:30 AM" when both ends share a period, "11:30 AM–1:00 PM" otherwise.
 * Ranges that span days include a short date on each side.
 */
export function formatTimeRange(startISO: string | Date, endISO: string | Date): string {
  const a = toDate(startISO);
  const b = toDate(endISO);
  if (isNaN(a.getTime())) return '';
  if (isNaN(b.getTime())) return fmtTime(a, true);

  const sameDay = startOfDay(a) === startOfDay(b);
  if (!sameDay) {
    const date = (d: Date) => d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return `${date(a)}, ${fmtTime(a, true)} – ${date(b)}, ${fmtTime(b, true)}`;
  }
  const samePeriod = period(a) === period(b);
  return `${fmtTime(a, !samePeriod)}–${fmtTime(b, true)}`;
}

/** Short date for headers: "Tue, Sep 30". */
export function formatShortDate(iso: string | Date): string {
  const d = toDate(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Monday 00:00 local of the week containing `now`. */
export function currentWeekStart(now: Date = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Monday 00:00 local of the most recent week that has fully ended. */
export function lastFullWeekStart(now: Date = new Date()): Date {
  const d = currentWeekStart(now);
  d.setDate(d.getDate() - 7);
  return d;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const NAIVE_MINUTES = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * The backend stores and compares event times as naive local ISO
 * ("YYYY-MM-DDTHH:mm:ss", no Z, no offset). A Date or an offset-bearing string
 * becomes the same instant on the local wall clock. Naive and date-only strings
 * keep their wall clock (a minute-precision value gains ":00"). Anything else
 * is returned as is for the backend to reject.
 */
export function toNaiveLocalISO(value: string | Date): string {
  if (typeof value === 'string') {
    if (NAIVE_MINUTES.test(value)) return `${value}:00`;
    if (!WITH_OFFSET.test(value)) return value;
    value = new Date(value);
  }
  if (isNaN(value.getTime())) throw new RangeError('Invalid time value');
  return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`
    + `T${pad2(value.getHours())}:${pad2(value.getMinutes())}:${pad2(value.getSeconds())}`;
}
