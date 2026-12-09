import { useSyncExternalStore } from 'react';
import type { Calendar } from '../../types';

const KEY = 'loom:inbox:timeline';
const listeners = new Set<() => void>();

function read(): number | null {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setStoredTimeline(id: number) {
  try { localStorage.setItem(KEY, String(id)); } catch { /* storage unavailable */ }
  listeners.forEach(l => l());
}

/**
 * The timeline inbox items are scheduled to: the last one picked, else the
 * first timeline. Shared by the page and the quick-capture panel.
 */
export function useInboxTimeline(timelines: Calendar[]): { target: Calendar | null; setTarget: (id: number) => void } {
  const stored = useSyncExternalStore(subscribe, read);
  const target = timelines.find(t => t.id === stored) ?? timelines[0] ?? null;
  return { target, setTarget: setStoredTimeline };
}
