// The undo stack as its callers use it: a handler pushes an entry and hands
// `undo` to a toast in the same breath, and a user can press Ctrl+Z again
// before the last undo's request has come back.

import { beforeEach, describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { UndoProvider, useUndo, type UndoEntry } from '../contexts/UndoContext';

const seen = { undo: null as ReturnType<typeof useUndo> | null };
function Probe() {
  const value = useUndo();
  useLayoutEffect(() => { seen.undo = value; });
  return null;
}
const ctx = () => seen.undo!;

let log: string[] = [];
function entry(name: string, undo?: () => Promise<void>): UndoEntry {
  return {
    label: name,
    undo: undo ?? (async () => { log.push(`undo ${name}`); }),
    redo: async () => { log.push(`redo ${name}`); },
  };
}

beforeEach(() => {
  log = [];
  render(<UndoProvider><Probe /></UndoProvider>);
});

describe('undo read before a push', () => {
  it('undoes the entry pushed just before the call, not the one under it', async () => {
    act(() => ctx().push(entry('A')));
    // A handler's `undo` comes from the render before its own push.
    await act(async () => {
      const { push, undo } = ctx();
      push(entry('B'));
      await undo();
    });
    expect(log).toEqual(['undo B']);
  });

  it('undoes the entry pushed just before the call when the stack was empty', async () => {
    await act(async () => {
      const { push, undo } = ctx();
      push(entry('A'));
      await undo();
    });
    expect(log).toEqual(['undo A']);
    expect(ctx().canUndo).toBe(false);
  });

  it('keeps undo and redo the same functions across pushes and undos', async () => {
    const { undo, redo } = ctx();
    act(() => ctx().push(entry('A')));
    await act(() => ctx().undo());
    expect(ctx().undo).toBe(undo);
    expect(ctx().redo).toBe(redo);
  });
});

describe('quick repeated undo and redo', () => {
  it('runs one undo at a time, each on its own entry', async () => {
    let finishB!: () => void;
    const slowB = entry('B', () => { log.push('undo B'); return new Promise<void>(r => { finishB = r; }); });
    act(() => { ctx().push(entry('A')); ctx().push(slowB); });

    let first!: Promise<void>, second!: Promise<void>;
    await act(async () => { first = ctx().undo(); second = ctx().undo(); });
    expect(log).toEqual(['undo B']); // A waits for B's request to come back

    await act(async () => { finishB(); await first; await second; });
    expect(log).toEqual(['undo B', 'undo A']);
  });

  it('runs every call of a burst once, in order, and stops at the ends of the stack', async () => {
    act(() => { ctx().push(entry('A')); ctx().push(entry('B')); ctx().push(entry('C')); });

    await act(async () => {
      const { undo } = ctx();
      await Promise.all([undo(), undo(), undo(), undo()]);
    });
    expect(log).toEqual(['undo C', 'undo B', 'undo A']);
    expect(ctx().canUndo).toBe(false);
    expect(ctx().canRedo).toBe(true);

    log = [];
    await act(async () => {
      const { redo } = ctx();
      await Promise.all([redo(), redo(), redo(), redo()]);
    });
    expect(log).toEqual(['redo A', 'redo B', 'redo C']);
    expect(ctx().canUndo).toBe(true);
    expect(ctx().canRedo).toBe(false);
  });

  it('keeps an entry whose undo fails on top, so the next undo retries it', async () => {
    let calls = 0;
    const flaky = entry('B', async () => {
      calls += 1;
      log.push('undo B');
      if (calls === 1) throw new Error('404');
    });
    act(() => { ctx().push(entry('A')); ctx().push(flaky); });

    await act(async () => {
      const first = ctx().undo();
      const second = ctx().undo();
      await expect(first).rejects.toThrow('404');
      await second;
    });
    expect(log).toEqual(['undo B', 'undo B']);
    expect(ctx().canUndo).toBe(true);

    await act(() => ctx().undo());
    expect(log).toEqual(['undo B', 'undo B', 'undo A']);
    expect(ctx().canUndo).toBe(false);
  });
});

describe('keyboard', () => {
  const press = (init: KeyboardEventInit) => act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  });

  it('undoes on Ctrl+Z and redoes on Ctrl+Shift+Z', async () => {
    act(() => ctx().push(entry('A')));
    await press({ key: 'z', ctrlKey: true });
    expect(log).toEqual(['undo A']);
    await press({ key: 'Z', ctrlKey: true, shiftKey: true });
    expect(log).toEqual(['undo A', 'redo A']);
    expect(ctx().canRedo).toBe(false);
  });
});
