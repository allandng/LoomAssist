// A small monochrome "synced 3m ago" label for external connections, shown
// only in time-grid views (Day / Week) when at least one connection exists.
// Updates every 30s. Disappears entirely in local-only mode.
//
// Anchored to the grid's top-right corner (absolute inside the grid wrapper).

import { useEffect, useState } from 'react';
import styles from './TodayLineFreshness.module.css';
import { Badge } from '../ui';
import { useSync } from '../../contexts/SyncContext';
import { useIsVisibleRef } from '../../hooks/usePageVisibility';
import { relativeTime } from '../../lib/time';
import { latestSync } from './syncBadge';

export function TodayLineFreshness({ view }: { view: string }) {
  const { connections } = useSync();
  // Force a re-render every 30s so the relative-time label stays fresh.
  const [, setTick] = useState(0);
  const visibleRef = useIsVisibleRef();
  useEffect(() => {
    const id = setInterval(() => {
      if (!visibleRef.current) return;
      setTick(t => t + 1);
    }, 30_000);
    return () => clearInterval(id);
  }, [visibleRef]);

  // Time-grid views only: Day + Week.
  if (view !== 'Day' && view !== 'Week') return null;
  if (connections.length === 0)          return null;

  const latest = latestSync(connections);
  if (!latest) return null;

  const label = `Synced ${relativeTime(latest)}`;
  return (
    <div
      className={styles.freshness}
      role="status"
      aria-live="polite"
      aria-label={`Connections ${label.toLowerCase()}`}
    >
      <Badge size="sm" dot tone="neutral" className={styles.badge}>{label}</Badge>
    </div>
  );
}
