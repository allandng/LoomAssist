import { isExamLike } from '../../lib/eventClassification';

export interface DeadlineChip { label: string; urgent: boolean }

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export function deadlineChip(title: string, start: Date | null, now: Date, thresholdDays: number): DeadlineChip | null {
  if (!start || start <= now || !isExamLike(title)) return null;
  const diffMs = start.getTime() - now.getTime();
  if (diffMs > thresholdDays * DAY_MS) return null;
  const urgent = diffMs < DAY_MS;
  return { urgent, label: urgent ? `${Math.ceil(diffMs / HOUR_MS)}h` : `${Math.ceil(diffMs / DAY_MS)}d` };
}
