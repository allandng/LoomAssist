import { useState, useRef, useCallback } from 'react';
import type { Calendar } from '../../types';
import { densityByDay, type Occurrence } from './occurrences';
import { DEFAULT_TIMELINE_COLOR } from '../../lib/colors';
import { Segmented, TLDot } from '../ui';
import styles from './YearView.module.css';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function monthDays(year: number, month: number): (number | null)[] {
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array(firstDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

type YearMode = 'year' | 'semester';

interface YearViewProps {
  /** Visible occurrences: every date of a series counts. */
  occurrences: Occurrence[];
  /** The displayed year — owned by CalendarPage so the TopBar chevrons drive it. */
  year: number;
  onYearChange: (year: number) => void;
  onDayClick: (date: Date) => void;
  onMonthClick: (date: Date) => void;
  timelines?: Calendar[];
  onOccurrenceClick?: (o: Occurrence) => void;
}

/**
 * Custom Year view (not a FullCalendar view). Navigation lives in the TopBar
 * via CalendarNavContext; here only the Year / Semester mode switch remains.
 * Scroll-wheel pages years; a month name opens Month view, a day opens Day view.
 */
export function YearView({ occurrences, year, onYearChange, onDayClick, onMonthClick, timelines = [], onOccurrenceClick }: YearViewProps) {
  const [mode, setMode] = useState<YearMode>('year');
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleWheel = useCallback((e: React.WheelEvent) => {
    if (wheelTimerRef.current) return;
    onYearChange(e.deltaY > 0 ? year + 1 : year - 1);
    wheelTimerRef.current = setTimeout(() => { wheelTimerRef.current = null; }, 200);
  }, [onYearChange, year]);

  // Per-day density: occurrence count + the dominant timeline's color, so each
  // mini month shows 1–3 density dots pre-navigation.
  const dayDensity = new Map<string, { count: number; byCal: Record<number, number> }>();
  for (const [ds, byCal] of densityByDay(occurrences)) {
    dayDensity.set(ds, { count: Object.values(byCal).reduce((a, b) => a + b, 0), byCal });
  }

  const dotColorFor = (byCal: Record<number, number>): string => {
    let bestId = -1;
    let bestN = -1;
    for (const [id, n] of Object.entries(byCal)) {
      if (n > bestN) { bestN = n; bestId = Number(id); }
    }
    return timelines.find(t => t.id === bestId)?.color ?? DEFAULT_TIMELINE_COLOR;
  };

  return (
    <div className={styles.root} onWheel={handleWheel}>
      <div className={styles.toolbar}>
        <Segmented<YearMode>
          size="sm"
          aria-label="Year layout"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'year', label: 'Year' },
            { value: 'semester', label: 'Semester' },
          ]}
        />
      </div>

      {mode === 'semester' ? (
        <SemesterView
          year={year}
          occurrences={occurrences}
          timelines={timelines}
          onOccurrenceClick={onOccurrenceClick}
        />
      ) : (
        <div className={styles.grid}>
          {Array.from({ length: 12 }, (_, m) => {
            const cells = monthDays(year, m);
            return (
              <div key={m} className={styles.month}>
                <button
                  type="button"
                  className={styles.monthName}
                  onClick={() => onMonthClick(new Date(year, m, 1))}
                  title={`Open ${MONTH_NAMES[m]} ${year} in Month view`}
                >
                  {MONTH_NAMES[m]}
                </button>
                <div className={styles.dow} aria-hidden="true">
                  {DOW.map((d, i) => <span key={i}>{d}</span>)}
                </div>
                <div className={styles.days}>
                  {cells.map((day, i) => {
                    if (!day) return <span key={i} className={styles.empty} />;
                    const ds = `${year}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const isToday = ds === todayStr;
                    const density = dayDensity.get(ds);
                    const dotCount = density ? (density.count >= 5 ? 3 : density.count >= 3 ? 2 : 1) : 0;
                    const dotColor = density ? dotColorFor(density.byCal) : undefined;
                    const date = new Date(year, m, day);
                    const n = density?.count ?? 0;
                    const label = `${date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, ${n === 0 ? 'no events' : n === 1 ? '1 event' : `${n} events`}`;
                    return (
                      <button
                        key={i}
                        type="button"
                        className={`${styles.day} ${isToday ? styles.today : ''}`}
                        onClick={() => onDayClick(date)}
                        aria-current={isToday ? 'date' : undefined}
                        aria-label={label}
                        title={label}
                      >
                        <span className={styles.dayNum}>{day}</span>
                        {dotCount > 0 && (
                          <span className={styles.dots} aria-hidden="true">
                            {Array.from({ length: dotCount }, (_, di) => (
                              <span key={di} className={styles.dot} style={{ background: dotColor }} />
                            ))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface SemesterViewProps {
  year: number;
  occurrences: Occurrence[];
  timelines: Calendar[];
  onOccurrenceClick?: (o: Occurrence) => void;
}

function SemesterView({ year, occurrences, timelines, onOccurrenceClick }: SemesterViewProps) {
  const courseTimelines = timelines.filter(t => t.is_course && t.term_start && t.term_end);

  if (courseTimelines.length === 0) {
    return (
      <p className={styles.semesterEmpty}>
        No course timelines yet. Mark a timeline as a course in its Edit menu (with a term start and end) to see it here.
      </p>
    );
  }

  return (
    <div className={styles.semester}>
      {courseTimelines.map(tl => {
        const start = new Date(tl.term_start!);
        const end   = new Date(tl.term_end!);
        const totalMs = end.getTime() - start.getTime();
        if (totalMs <= 0) return null;
        const tlOccurrences = occurrences.filter(o =>
          o.event.calendar_id === tl.id && o.start >= start && o.start <= end && o.start.getFullYear() === year);

        return (
          <div key={tl.id} className={styles.course}>
            <div className={styles.courseHead}>
              <TLDot color={tl.color} size={8} />
              <span className={styles.courseName}>{tl.name}</span>
              {tl.course_code && <span className={styles.courseCode}>{tl.course_code}</span>}
              <span className={styles.courseTerm}>
                {start.toLocaleDateString([], { month: 'short', day: 'numeric' })} – {end.toLocaleDateString([], { month: 'short', day: 'numeric' })}
              </span>
            </div>
            <div className={styles.track}>
              {tlOccurrences.map(o => {
                const pct = ((o.start.getTime() - start.getTime()) / totalMs) * 100;
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={styles.tick}
                    onClick={() => onOccurrenceClick?.(o)}
                    aria-label={`${o.event.title}, ${o.start.toLocaleDateString()}`}
                    title={`${o.event.title} — ${o.start.toLocaleDateString()}`}
                    style={{ left: `${pct}%`, background: tl.color }}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
