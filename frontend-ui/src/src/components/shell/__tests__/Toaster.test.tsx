import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { Toaster } from '../Toaster';
import toasterStyles from '../Toaster.module.css';
import modalStyles from '../../modals/ModalShell.module.css';
import { ModalRoot } from '../../modals/ModalRoot';
import { Providers } from '../../modals/__tests__/harness';
import { probe } from '../../modals/__tests__/fixtures';
import { bodyTokens, readSource, withTokens } from '../../../styles/__tests__/themeCascade';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
  checkConflicts: vi.fn(async () => ({ conflicts: [] })),
  createEvent: vi.fn(async () => { throw new Error('HTTP 500'); }),
  createCalendar: vi.fn(async (p: { name: string }) => ({ id: 2, description: '', color: '#6366F1', ...p })),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));

/*
 * jsdom cannot lay out, so the geometry is worked out the way the browser
 * would: every rule of the stylesheet whose selector matches the element in
 * the live document applies, in source order, with tokens and viewport units
 * filled in. The window sizes are the app's default and its minimum.
 */
const tokens = bodyTokens(readSource('../../../styles/tokens.css', import.meta.url), 'dark');
const WINDOWS = [[1280, 820], [960, 640]] as const;

type Rule = { selectors: string[]; decls: Record<string, string> };

function rules(path: string): Rule[] {
  const css = readSource(path, import.meta.url).replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({
    selectors: m[1].split(',').map(s => s.trim()),
    decls: Object.fromEntries(m[2].split(';').map(d => d.trim()).filter(Boolean).map(d => {
      const i = d.indexOf(':');
      return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
    })),
  }));
}

/** A CSS-module selector as it reads in the DOM: local classes hashed, :global() unwrapped. */
function domSelector(sel: string, local: Record<string, string>): string {
  let out = '';
  for (let i = 0; i < sel.length;) {
    if (sel.startsWith(':global(', i)) {
      let depth = 1, j = i + ':global('.length;
      for (; depth; j++) depth += sel[j] === '(' ? 1 : sel[j] === ')' ? -1 : 0;
      out += sel.slice(i + ':global('.length, j - 1);
      i = j;
      continue;
    }
    const cls = /^\.([A-Za-z_][\w-]*)/.exec(sel.slice(i));
    if (cls) { out += `.${local[cls[1]] ?? cls[1]}`; i += cls[0].length; continue; }
    out += sel[i++];
  }
  return out;
}

function declarationsFor(el: Element, path: string, local: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rules(path)) {
    const applies = r.selectors.some(s => {
      try { return el.matches(domSelector(s, local)); } catch { return false; }
    });
    if (applies) Object.assign(out, r.decls);
  }
  return out;
}

/** A length in px: custom properties of the element first, then tokens, then vw and calc()/min(). */
function px(value: string, own: Record<string, string>, vw: number): number {
  let v = value;
  for (let k = 0; k < 4; k++) v = v.replace(/var\(\s*(--[\w-]+)\s*\)/g, (whole, name: string) => own[name] ?? whole);
  const expr = withTokens(v, tokens)
    .replace(/(\d*\.?\d+)vw/g, (_, n: string) => String((Number(n) * vw) / 100))
    .replace(/px/g, '')
    .replace(/calc\(/g, '(')
    .replace(/\b(min|max)\(/g, 'Math.$1(');
    return Function(`return (${expr});`)() as number;
}

/** Left and right edges of the toast stack and of the open sheet, in px from the window's left. */
function edges(vw: number) {
  const stack = screen.getByTestId('toaster');
  const s = declarationsFor(stack, '../Toaster.module.css', toasterStyles);
  const stackRight = vw - px(s.right, s, vw);
  const sheet = screen.getByRole('dialog');
  const p = declarationsFor(sheet, '../../modals/ModalShell.module.css', modalStyles);
  const sheetLeft = vw - px(p.right, p, vw) - px(p.width, p, vw);
  return { stackLeft: stackRight - px(s.width, s, vw), stackRight, sheetLeft, anchoredAtBottom: !!s.bottom && !s.top };
}

function expectBesideTheSheet() {
  for (const [vw] of WINDOWS) {
    const e = edges(vw);
    // Clear of the sheet, so its footer buttons can be pressed; whole and on screen.
    expect(e.stackRight, `${vw}px window`).toBeLessThanOrEqual(e.sheetLeft);
    expect(e.stackLeft, `${vw}px window`).toBeGreaterThanOrEqual(0);
    // Anchored at the bottom, so it never climbs over the top bar.
    expect(e.anchoredAtBottom).toBe(true);
  }
}

function renderApp() {
  render(<StrictMode><Providers><ModalRoot onSaved={vi.fn()} /><Toaster /></Providers></StrictMode>);
}

describe('toasts and an open sheet', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('the "Save failed" toast does not cover the event sheet, so the user can retry', async () => {
    renderApp();
    act(() => probe.modal.openEventEditor(null, '2026-12-11'));
    await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
    fireEvent.change(screen.getByRole('textbox', { name: 'Event title' }), { target: { value: 'Book club' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await within(await screen.findByTestId('toaster')).findByText('Save failed')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'New event' })).toBeTruthy();
    expectBesideTheSheet();
  });

  it('a "Timeline saved" toast moves clear of the next sheet the user opens', async () => {
    renderApp();
    act(() => probe.modal.openTimelineEditor());
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Physics' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create timeline' }));
    expect(await within(await screen.findByTestId('toaster')).findByText('Timeline saved')).toBeTruthy();

    act(() => probe.modal.openTimelineEditor());
    expect(await screen.findByRole('dialog', { name: 'New timeline' })).toBeTruthy();
    expectBesideTheSheet();
  });

  it('with no sheet open the stack stays at the bottom right', async () => {
    renderApp();
    act(() => probe.modal.openTimelineEditor());
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Physics' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create timeline' }));
    const stack = await screen.findByTestId('toaster');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const s = declarationsFor(stack, '../Toaster.module.css', toasterStyles);
    expect(px(s.right, s, 1280)).toBe(24);
    expect(px(s.bottom, s, 1280)).toBe(24);
  });
});
