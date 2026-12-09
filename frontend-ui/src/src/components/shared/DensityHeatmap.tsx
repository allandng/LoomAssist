import { useState, useMemo } from 'react';
import styles from './DensityHeatmap.module.css';
import type { Event } from '../../types';
import { toFCEvents } from '../../lib/eventUtils';
import { IconButton } from '../ui/Button';
import { Icons } from './Icon';

const INTENSITY = [
  styles.hmL0, styles.hmL1, styles.hmL2, styles.hmL3, styles.hmL4,
] as const;

type HeatmapRange = 'month' | 'trailing12w';

interface DensityHeatmapProps {
  events: Event[];
  onDayClick?: (date: Date) => void;
  range?: HeatmapRange;
}

/** Occurrences per local calendar day, keyed by `dayKey`. */
type DayCounts = Map<string, number>;

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** An all-day occurrence starts as a bare `YYYY-MM-DD`, which is a local date, not UTC midnight. */
function parseLocal(start: string): Date {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start);
  return date ? new Date(+date[1], +date[2] - 1, +date[3]) : new Date(start);
}

/** Recurring series are expanded exactly as the calendar draws them; prep blocks are not events. */
function countOccurrences(events: Event[]): DayCounts {
  const counts: DayCounts = new Map();
  for (const occ of events.flatMap(ev => toFCEvents(ev, []))) {
    if (occ.extendedProps?.isPrepBlock) continue;
    const d = parseLocal(String(occ.start));
    if (isNaN(d.getTime())) continue;
    const key = dayKey(d);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** 0 only for an empty day, so a single event never disappears beside a busy one. */
function level(count: number, max: number): number {
  return count === 0 ? 0 : Math.min(4, Math.ceil((count / max) * 4));
}

function eventsLabel(n: number): string {
  return `${n} event${n === 1 ? '' : 's'}`;
}

function dayLabel(d: Date): string {
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/**
 * Month-at-a-glance (or trailing 12 weeks) event density grid. Every cell is a
 * labelled button ("Mar 4: 3 events"); `onDayClick` receives the local date.
 * Level classes `hmL0`–`hmL4` are shared with the Energy map widget.
 */
export function DensityHeatmap({ events, onDayClick, range = 'month' }: DensityHeatmapProps) {
  const counts = useMemo(() => countOccurrences(events), [events]);
  return range === 'trailing12w'
    ? <Trailing12W counts={counts} onDayClick={onDayClick} />
    : <MonthHeatmap counts={counts} onDayClick={onDayClick} />;
}

interface ViewProps {
  counts: DayCounts;
  onDayClick?: (date: Date) => void;
}

function Legend() {
  return (
    <div className={styles.legend} aria-hidden="true">
      <span className={styles.legendLabel}>Less busy</span>
      <div className={styles.legendSwatches}>
        {INTENSITY.map((cls, i) => (
          <span key={i} className={`${styles.legendSwatch} ${cls}`} />
        ))}
      </div>
      <span className={styles.legendLabel}>More busy</span>
    </div>
  );
}

function MonthHeatmap({ counts, onDayClick }: ViewProps) {
  const [offset, setOffset] = useState(0);

  const view = useMemo(() => {
    const today = new Date();
    const anchor = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    const year = anchor.getFullYear();
    const month = anchor.getMonth();
    return {
      year,
      month,
      todayDate: today.getDate(),
      daysInMonth: new Date(year, month + 1, 0).getDate(),
      startDow: anchor.getDay(),
      monthLabel: anchor.toLocaleString([], { month: 'long', year: 'numeric' }),
    };
  }, [offset]);
  const { year, month, todayDate, daysInMonth, startDow, monthLabel } = view;

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const date = new Date(year, month, i + 1);
    return { date, count: counts.get(dayKey(date)) ?? 0 };
  });
  const maxCount = Math.max(...days.map(d => d.count), 1);
  const isNow    = offset === 0;

  return (
    <div className={styles.heatmap}>
      <div className={styles.heatmapHeader}>
        <IconButton size="sm" icon={Icons.chevronLeft} label="Previous month" onClick={() => setOffset(o => o - 1)} />
        <span className={styles.heatmapMonth}>{monthLabel}</span>
        <IconButton size="sm" icon={Icons.chevronRight} label="Next month" onClick={() => setOffset(o => o + 1)} />
      </div>
      <div className={styles.heatmapGrid} role="grid" aria-label={`Events per day, ${monthLabel}`}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <div key={i} className={styles.heatmapDow} aria-hidden="true">{d}</div>
        ))}
        {Array.from({ length: startDow }, (_, i) => (
          <div key={`pad${i}`} className={styles.heatmapEmpty} aria-hidden="true" />
        ))}
        {days.map(({ date, count }) => {
          const day     = date.getDate();
          const isToday = isNow && day === todayDate;
          return (
            <button
              key={day}
              type="button"
              className={[styles.heatmapCell, INTENSITY[level(count, maxCount)], isToday ? styles.heatmapToday : ''].join(' ')}
              onClick={() => onDayClick?.(date)}
              aria-label={`${dayLabel(date)}: ${eventsLabel(count)}${isToday ? ' (today)' : ''}`}
              title={`${dayLabel(date)}: ${eventsLabel(count)}`}
              aria-current={isToday ? 'date' : undefined}
            >
              {day}
            </button>
          );
        })}
      </div>
      <Legend />
    </div>
  );
}

function Trailing12W({ counts, onDayClick }: ViewProps) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Anchor on the coming Saturday so columns align by week (Sun..Sat).
  const anchorEnd = new Date(today);
  anchorEnd.setDate(anchorEnd.getDate() + (6 - today.getDay()));
  const anchorStart = new Date(anchorEnd);
  anchorStart.setDate(anchorStart.getDate() - (12 * 7 - 1));

  const weeks: Date[][] = [];
  for (let w = 0; w < 12; w++) {
    const week: Date[] = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(anchorStart);
      day.setDate(anchorStart.getDate() + w * 7 + d);
      week.push(day);
    }
    weeks.push(week);
  }
  const maxCount = Math.max(...weeks.flat().map(day => counts.get(dayKey(day)) ?? 0), 1);

  const monthLabels: { col: number; label: string }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, col) => {
    const m = week[0].getMonth();
    if (m !== lastMonth) {
      monthLabels.push({ col, label: week[0].toLocaleString([], { month: 'short' }) });
      lastMonth = m;
    }
  });

  return (
    <div className={`${styles.heatmap} ${styles.tw12}`}>
      <div className={styles.tw12MonthRow} aria-hidden="true">
        {monthLabels.map(({ col, label }) => (
          <span key={col} className={styles.tw12MonthLabel} style={{ gridColumnStart: col + 1 }}>
            {label}
          </span>
        ))}
      </div>
      <div className={styles.tw12Grid} role="grid" aria-label="Events per day, last 12 weeks">
        {weeks.map((week, w) =>
          week.map((day, d) => {
            const count = counts.get(dayKey(day)) ?? 0;
            const isToday = day.getTime() === today.getTime();
            const isFuture = day.getTime() > today.getTime();
            return (
              <button
                key={`${w}-${d}`}
                type="button"
                className={[
                  styles.tw12Cell,
                  INTENSITY[level(count, maxCount)],
                  isToday ? styles.heatmapToday : '',
                  isFuture ? styles.cellFuture : '',
                ].join(' ')}
                onClick={() => onDayClick?.(new Date(day))}
                aria-label={`${dayLabel(day)}: ${eventsLabel(count)}${isToday ? ' (today)' : ''}`}
                title={`${dayLabel(day)}: ${eventsLabel(count)}`}
                aria-current={isToday ? 'date' : undefined}
              />
            );
          }),
        )}
      </div>
      <Legend />
    </div>
  );
}
