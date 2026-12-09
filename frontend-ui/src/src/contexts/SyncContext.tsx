// Phase v3.0: SyncContext — owns the connections list, the EventSource on
// /sync/events, and the aggregate review count surfaced in the Calendar
// sidebar's "Pending Review (N)" entry.
//
// Wraps <Shell/> outside the router so route changes don't disconnect the SSE
// stream. EventSource auto-reconnects with a 1.5-second backoff on close.

import { createContext, useContext, useState, useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  type Connection, type SyncStatus,
  listConnections, getSyncStatus,
  runAllSync, runOneSync,
  pauseConnection, resumeConnection,
  SYNC_EVENTS_URL,
} from '../api';
import { useNotifications } from '../store/notifications';

interface SyncContextValue {
  connections: Connection[];
  statuses:    SyncStatus[];
  reviewCount: number;
  /** The first connections fetch has settled, successfully or not. */
  loaded: boolean;
  /** Why the last connections fetch failed; null after a successful one. */
  error: string | null;
  refreshConnections: () => Promise<void>;
  refreshStatuses:    () => Promise<void>;
  runAll:  () => Promise<void>;
  runOne:  (id: string) => Promise<void>;
  pause:   (id: string) => Promise<void>;
  resume:  (id: string) => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [statuses,    setStatuses]    = useState<SyncStatus[]>([]);
  const [loaded,      setLoaded]      = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const esRef        = useRef<EventSource | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const { addNotification } = useNotifications();

  // Cache the last connections snapshot inside a ref so the SSE handler can
  // look up display names by id without re-subscribing on every change.
  const connectionsRef = useRef<Connection[]>([]);
  useEffect(() => { connectionsRef.current = connections; }, [connections]);

  const reviewCount = useMemo(
    () => statuses.reduce((acc, s) => acc + (s.pending_review_count || 0), 0),
    [statuses],
  );

  const refreshConnections = useCallback(async () => {
    try {
      setConnections(await listConnections());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
    }
  }, []);

  const refreshStatuses = useCallback(async () => {
    try { setStatuses(await getSyncStatus()); } catch { /* offline */ }
  }, []);

  // ── Boot fetch ─────────────────────────────────────────────────────────────
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshConnections();
    refreshStatuses();
  }, [refreshConnections, refreshStatuses]);

  // ── EventSource subscription with backoff ─────────────────────────────────
  useEffect(() => {
    function connect() {
      // Guard against double-connect: tab-out/tab-in flicker can stack
      // pending reconnects, leaving multiple live EventSource instances.
      if (esRef.current) {
        try { esRef.current.close(); } catch { /* already closed */ }
        esRef.current = null;
      }
      const es = new EventSource(SYNC_EVENTS_URL);
      esRef.current = es;
      es.onmessage = ev => {
        try {
          const payload = JSON.parse(ev.data);
          // The runner emits {conn_id, phase: 'start'|'done', review_count?, last_synced_at?}.
          // 'done' is the right signal to refresh the cached lists AND post a
          // notification (collapsed under the connection's display name).
          if (payload?.phase === 'done') {
            const conn = connectionsRef.current.find(c => c.id === payload.conn_id);
            const collapseKey = conn?.display_name || payload.conn_id;
            const reviewN = Number(payload.review_count) || 0;
            if (reviewN > 0) {
              addNotification({
                type: 'warning',
                title: `${conn?.display_name ?? 'Sync'} done — ${reviewN} need review`,
                message: 'Open Sync Review to resolve.',
                collapseKey,
                autoRemoveMs: 30_000,
              });
            } else {
              // A clean sync is phase noise — ambient severity so it auto-removes
              // and never increments the bell badge (WS7 #4). The review-needed
              // branch above stays standard: it's actionable and should badge.
              addNotification({
                type: 'info',
                title: `${conn?.display_name ?? 'Sync'} synced`,
                severity: 'ambient',
                collapseKey,
                autoRemoveMs: 8_000,
              });
            }
            refreshConnections();
            refreshStatuses();
          }
        } catch { /* ignore malformed */ }
      };
      es.onerror = () => {
        es.close();
        esRef.current = null;
        // Clear any pending reconnect before scheduling a new one — otherwise
        // tab-out/tab-in can stack timers and spawn multiple connections.
        if (reconnectRef.current != null) {
          window.clearTimeout(reconnectRef.current);
        }
        reconnectRef.current = window.setTimeout(() => {
          reconnectRef.current = null;
          connect();
        }, 1500);
      };
    }
    // A reload or navigation runs no React cleanup, so the stream is closed on
    // pagehide; otherwise each reload leaves one open until the browser's
    // per-host socket limit is spent. A page restored from the back/forward
    // cache opens it again.
    function disconnect() {
      esRef.current?.close();
      esRef.current = null;
      if (reconnectRef.current != null) window.clearTimeout(reconnectRef.current);
      reconnectRef.current = null;
    }
    function onPageShow(e: PageTransitionEvent) {
      if (e.persisted) connect();
    }
    connect();
    window.addEventListener('pagehide', disconnect);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('pagehide', disconnect);
      window.removeEventListener('pageshow', onPageShow);
      disconnect();
    };
  }, [refreshConnections, refreshStatuses, addNotification]);

  // ── Sleep/wake: fire an immediate sync on focus if any connection is stale.
  // Per design doc §11 R8: macOS sleep can leave the in-app data stale at
  // next open; an immediate sync on window focus turns "open the app" into
  // an implicit "sync now" for users with stale state.
  //
  // Guards: in-flight flag + 5s debounce — rapid tab-out/tab-in flicker (or
  // multiple windows fighting for focus) used to fire multiple syncs in a
  // burst, which the SSE stream then echoed back as a flood.
  const focusInFlightRef = useRef(false);
  const lastFocusSyncRef = useRef(0);
  useEffect(() => {
    function onFocus() {
      if (focusInFlightRef.current) return;
      if (Date.now() - lastFocusSyncRef.current < 5000) return;
      const STALE_MS = 60_000;
      const stale = connectionsRef.current.some(c => {
        if (c.status !== 'connected') return false;
        if (!c.last_synced_at)        return true;
        const t = new Date(c.last_synced_at).getTime();
        return Date.now() - t > STALE_MS;
      });
      if (!stale) return;
      focusInFlightRef.current = true;
      lastFocusSyncRef.current = Date.now();
      runAllSync()
        .catch(() => { /* offline grace — runner will catch next cycle */ })
        .finally(() => { focusInFlightRef.current = false; });
    }
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  const runAll = useCallback(async () => {
    await runAllSync();
    await refreshStatuses();
  }, [refreshStatuses]);

  const runOne = useCallback(async (id: string) => {
    await runOneSync(id);
    await refreshStatuses();
  }, [refreshStatuses]);

  const pause = useCallback(async (id: string) => {
    await pauseConnection(id);
    await Promise.all([refreshConnections(), refreshStatuses()]);
  }, [refreshConnections, refreshStatuses]);

  const resume = useCallback(async (id: string) => {
    await resumeConnection(id);
    await Promise.all([refreshConnections(), refreshStatuses()]);
  }, [refreshConnections, refreshStatuses]);

  const value = useMemo<SyncContextValue>(() => ({
    connections, statuses, reviewCount, loaded, error,
    refreshConnections, refreshStatuses,
    runAll, runOne, pause, resume,
  }), [connections, statuses, reviewCount, loaded, error, refreshConnections, refreshStatuses,
       runAll, runOne, pause, resume]);

  return <SyncContext value={value}>{children}</SyncContext>;
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
