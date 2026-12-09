import styles from './DayHeader.module.css';
import { Badge } from '../ui';

// Localized short weekday names indexed by day-of-week (0 = Sunday).
// 2023-01-01 is a Sunday; local-midnight dates keep the label stable.
const WEEKDAY_SHORT: string[] = Array.from({ length: 7 }, (_, i) =>
  new Date(2023, 0, 1 + i).toLocaleDateString([], { weekday: 'short' }),
);

interface DayHeaderProps {
  viewType: string;
  /** FullCalendar's day-of-week, 0 = Sunday. */
  dow: number;
  date: Date;
  isToday: boolean;
  /** FullCalendar's own label, the fallback. */
  text: string;
  /** Agenda only: the id FullCalendar's header cell is labelled by. */
  textId?: string;
}

/**
 * Column headers: weekday small caps + day number (accent disc on today).
 * Month view carries only the weekday. The agenda gets one left-aligned row,
 * "Mon, Dec 7", with a Today badge.
 */
export function DayHeader({ viewType, dow, date, isToday, text, textId }: DayHeaderProps) {
  if (viewType.startsWith('list')) {
    return (
      <span className={styles.agendaDay}>
        <span id={textId} className={styles.agendaLabel}>
          {date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
        </span>
        {isToday && <Badge size="sm" tone="accent">Today</Badge>}
      </span>
    );
  }
  // Use FC's day-of-week index, not `date`: in month view the header
  // dates are UTC-midnight, so formatting them locally shifts the label a
  // day west of Greenwich (SAT above the Sunday column).
  const label = WEEKDAY_SHORT[dow] ?? text;
  if (viewType === 'dayGridMonth') {
    return <span className={styles.colDow}>{label}</span>;
  }
  return (
    <>
      <span className={[styles.colDow, isToday ? styles.colDowToday : ''].join(' ')}>{label}</span>
      <span className={[styles.colNum, isToday ? styles.colNumToday : ''].join(' ')}>{date.getDate()}</span>
    </>
  );
}
