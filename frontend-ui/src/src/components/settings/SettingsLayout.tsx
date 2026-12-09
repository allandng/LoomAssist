// Shared frame for every /settings route: a collapsible left rail with the
// section nav (state under `loom:panel:settings`) and a narrow, scrollable
// content column. Mirrors the "page with its own left panel" grammar used by
// Calendar and Focus. Until the user picks, the rail is icons below 1200px.

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Page, IconButton, Icons } from '../ui';
import { SettingsNav } from './SettingsNav';
import styles from './SettingsLayout.module.css';

const PANEL_KEY = 'loom:panel:settings';
const NARROW = '(max-width: 1199px)';

type Stored = 'collapsed' | 'open' | null;

function readStored(): Stored {
  try {
    const v = localStorage.getItem(PANEL_KEY);
    return v === 'collapsed' || v === 'open' ? v : null;
  } catch { return null; }
}

function narrowQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(NARROW) : null;
}

/** True while the window is narrower than 1200px. */
function useNarrowWindow(): boolean {
  const [narrow, setNarrow] = useState(() => narrowQuery()?.matches ?? false);
  useEffect(() => {
    const mq = narrowQuery();
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return narrow;
}

export function SettingsLayout({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<Stored>(readStored);
  const narrow = useNarrowWindow();
  const collapsed = stored ? stored === 'collapsed' : narrow;

  const toggle = useCallback(() => {
    const next: Stored = collapsed ? 'open' : 'collapsed';
    setStored(next);
    try { localStorage.setItem(PANEL_KEY, next); } catch { /* ignore */ }
  }, [collapsed]);

  // The shell's B toggles the open page's panel.
  useEffect(() => {
    window.addEventListener('loom-panel-toggle', toggle);
    return () => window.removeEventListener('loom-panel-toggle', toggle);
  }, [toggle]);

  return (
    <Page bare>
      <aside className={`${styles.rail} ${collapsed ? styles.railCollapsed : ''}`}>
        <div className={styles.railScroll}>
          <SettingsNav collapsed={collapsed} />
        </div>
        <div className={styles.railFoot}>
          <IconButton
            size="sm"
            icon={collapsed ? Icons.chevronsRight : Icons.chevronsLeft}
            label={collapsed ? 'Expand settings navigation' : 'Collapse settings navigation'}
            aria-expanded={!collapsed}
            onClick={toggle}
          />
        </div>
      </aside>
      <Page narrow className={styles.content}>
        {children}
      </Page>
    </Page>
  );
}
