import styles from './DayHeader.module.css';
import { Badge } from '../ui';

const WEEKDAY_SHORT: string[] = Array.from({ length: 7 }, (_, i) =>
  new Date(2023, 0, 1 + i).toLocaleDateString([], { weekday: 'short' }),
);

interface DayHeaderProps {
  viewType: string;
  dow: number;
  date: Date;
  isToday: boolean;
  text: string;
  textId?: string;
}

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
