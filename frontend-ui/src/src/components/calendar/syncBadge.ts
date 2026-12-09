import { relativeTime } from '../../lib/time';
import type { LoadState } from './loadState';

interface ConnLike { last_synced_at: string | null; status: string }

export interface SyncBadge { label: string; error: boolean }

export function latestSync(connections: ConnLike[]): string | null {
  let best: string | null = null;
  let bestT = -Infinity;
  for (const c of connections) {
    const t = c.last_synced_at ? new Date(c.last_synced_at).getTime() : NaN;
    if (!isNaN(t) && t > bestT) { best = c.last_synced_at; bestT = t; }
  }
  return best;
}

export function syncBadge(load: LoadState, connections: ConnLike[], now: Date = new Date()): SyncBadge | null {
  if (load === 'error') return { label: "Can't load events", error: true };
  if (connections.length === 0) return null;
  if (connections.some(c => c.status === 'error' || c.status === 'auth_expired')) {
    return { label: 'Sync needs attention', error: true };
  }
  const latest = latestSync(connections);
  return { label: latest ? `Synced ${relativeTime(latest, now)}` : 'Not synced yet', error: false };
}
