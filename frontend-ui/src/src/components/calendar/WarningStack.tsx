import { Children, useState, type ReactNode } from 'react';
import styles from './WarningStack.module.css';
import { Button } from '../ui';

interface WarningStackProps {
  children: ReactNode;
}

/** Warnings shown before the rest fold behind "N more". */
const VISIBLE = 2;

/**
 * Vertical column for the calendar's contextual warnings (exam clusters,
 * wellness, procrastination radar, lecture takeaway). Positioned by the
 * grid's bottom-center dock in CalendarPage so it never overlaps the app
 * Toaster at bottom-right. Shows two at a time, in the order given; the rest
 * fold behind an "N more" toggle so the stack never buries the grid.
 */
export function WarningStack({ children }: WarningStackProps) {
  const [expanded, setExpanded] = useState(false);
  const items = Children.toArray(children);
  const hidden = items.length - VISIBLE;
  const shown = expanded || hidden <= 0 ? items : items.slice(0, VISIBLE);
  return (
    <div className={styles.stack} role="region" aria-label="Calendar warnings">
      {shown}
      {hidden > 0 && (
        <Button size="sm" variant="secondary" aria-expanded={expanded} onClick={() => setExpanded(e => !e)}>
          {expanded ? 'Show fewer' : `${hidden} more`}
        </Button>
      )}
    </div>
  );
}
