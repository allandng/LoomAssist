import { createContext, useContext, useState, useRef, useCallback, useMemo, type ReactNode } from 'react';
import { useShortcuts } from '../hooks/useShortcuts';

export interface UndoEntry {
  label: string;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
}

interface UndoState {
  stack: UndoEntry[];
  cursor: number; // points at last applied action; -1 = nothing done
}

type UndoAction =
  | { type: 'push'; entry: UndoEntry }
  | { type: 'undo' }
  | { type: 'redo' };

const MAX = 50;

function reducer(state: UndoState, action: UndoAction): UndoState {
  switch (action.type) {
    case 'push': {
      // drop any redoable entries beyond cursor
      const trimmed = state.stack.slice(0, state.cursor + 1);
      const next = [...trimmed, action.entry].slice(-MAX);
      return { stack: next, cursor: next.length - 1 };
    }
    case 'undo':
      return state.cursor < 0 ? state : { ...state, cursor: state.cursor - 1 };
    case 'redo':
      return state.cursor >= state.stack.length - 1 ? state : { ...state, cursor: state.cursor + 1 };
    default:
      return state;
  }
}

interface UndoContextValue {
  push: (entry: UndoEntry) => void;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  canUndo: boolean;
  canRedo: boolean;
}

const UndoContext = createContext<UndoContextValue | null>(null);

export function UndoProvider({ children }: { children: ReactNode }) {
  // The stack lives in a ref so push, undo and redo keep one identity and read
  // it as it is when they run: a handler that pushes and then hands `undo` to
  // a toast gets the entry it just pushed. Every operation queues behind the
  // one before, so a second Ctrl+Z waits for the first instead of running the
  // same entry again. An entry whose undo or redo rejects stays where it was.
  const stateRef = useRef<UndoState>({ stack: [], cursor: -1 });
  const tailRef = useRef<Promise<void>>(Promise.resolve());
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  // The queue waits on its own promise, not the caller's, so a rejection the
  // caller ignores still reaches the unhandled-rejection logger.
  const run = useCallback(<T,>(op: (state: UndoState) => Promise<T> | T): Promise<T> => {
    const prev = tailRef.current;
    let release!: () => void;
    tailRef.current = new Promise<void>(r => { release = r; });
    return prev.then(() => op(stateRef.current)).finally(release);
  }, []);

  const apply = useCallback((action: UndoAction) => {
    const next = reducer(stateRef.current, action);
    stateRef.current = next;
    setCanUndo(next.cursor >= 0);
    setCanRedo(next.cursor < next.stack.length - 1);
  }, []);

  const push = useCallback((entry: UndoEntry) => {
    void run(() => apply({ type: 'push', entry }));
  }, [run, apply]);

  const undo = useCallback(() => run(async ({ stack, cursor }) => {
    if (cursor < 0) return;
    await stack[cursor].undo();
    apply({ type: 'undo' });
  }), [run, apply]);

  const redo = useCallback(() => run(async ({ stack, cursor }) => {
    if (cursor >= stack.length - 1) return;
    await stack[cursor + 1].redo();
    apply({ type: 'redo' });
  }), [run, apply]);

  // Ctrl+Z / Shift+Z — force:true bypasses the typing guard
  useShortcuts(useMemo(() => [
    { key: 'z', ctrl: true,  force: true, handler: (e) => { e.preventDefault(); undo(); } },
    { key: 'Z', ctrl: true, shift: true, force: true, handler: (e) => { e.preventDefault(); redo(); } },
    // macOS Cmd+Z
    { key: 'z', meta: true,  force: true, handler: (e) => { e.preventDefault(); undo(); } },
    { key: 'Z', meta: true, shift: true,  force: true, handler: (e) => { e.preventDefault(); redo(); } },
  ], [undo, redo]));

  const value = useMemo(() => ({ push, undo, redo, canUndo, canRedo }), [push, undo, redo, canUndo, canRedo]);

  return <UndoContext value={value}>{children}</UndoContext>;
}

export function useUndo(): UndoContextValue {
  const ctx = useContext(UndoContext);
  if (!ctx) throw new Error('useUndo must be used inside UndoProvider');
  return ctx;
}
