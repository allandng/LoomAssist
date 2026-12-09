import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ScopeDialog, type ScopeAsk } from './ScopeDialog';
import type { RecurrenceScope } from './recurrenceEdit';

/** An ask function that resolves with the answer (null on cancel), and the element to render. */
export function useScopeDialog(): [(ask: ScopeAsk) => Promise<RecurrenceScope | null>, ReactNode] {
  const [open, setOpen] = useState<{ ask: ScopeAsk; n: number } | null>(null);
  const resolveRef = useRef<((scope: RecurrenceScope | null) => void) | null>(null);

  const askScope = useCallback((ask: ScopeAsk) => new Promise<RecurrenceScope | null>(resolve => {
    resolveRef.current?.(null); // a newer question cancels an unanswered one
    resolveRef.current = resolve;
    setOpen(prev => ({ ask, n: (prev?.n ?? 0) + 1 }));
  }), []);

  const answer = useCallback((scope: RecurrenceScope | null) => {
    resolveRef.current?.(scope);
    resolveRef.current = null;
    setOpen(null);
  }, []);

  const element = open ? <ScopeDialog key={open.n} ask={open.ask} onAnswer={answer} /> : null;
  return [askScope, element];
}
