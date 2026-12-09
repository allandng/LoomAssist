import { Children, useState, type ReactNode } from 'react';
import styles from './WarningStack.module.css';
import { Button } from '../ui';

interface WarningStackProps {
  children: ReactNode;
}

const VISIBLE = 2;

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
