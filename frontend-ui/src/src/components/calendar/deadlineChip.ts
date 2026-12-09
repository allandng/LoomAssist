import { isExamLike } from '../../lib/eventClassification';

/** The countdown chip on an event pill. */
export interface DeadlineChip { label: string; urgent: boolean }

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/**
 * A countdown for deadline-like events (exams, quizzes, anything due) that
 * start within `thresholdDays`. Neutral until under 24 hours, then urgent.
 * Meetings and classes get none.
 */
export function deadlineChip(title: string, start: Date | null, now: Date, thresholdDays: number): DeadlineChip | null {
  if (!start || start <= now || !isExamLike(title)) return null;
  const diffMs = start.getTime() - now.getTime();
  if (diffMs > thresholdDays * DAY_MS) return null;
  const urgent = diffMs < DAY_MS;
  return { urgent, label: urgent ? `${Math.ceil(diffMs / HOUR_MS)}h` : `${Math.ceil(diffMs / DAY_MS)}d` };
}
