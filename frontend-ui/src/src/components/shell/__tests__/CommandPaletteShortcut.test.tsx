// Ctrl+K opens the command palette over the page, also from a text field. A
// sheet, dialog or confirm that is already open owns the keyboard, so the
// palette does not open over it. This renders the whole app, the way a user
// meets it, with no backend.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import App from '../../../App';
import { confirm } from '../../ui';
import { getPendingDialog, popDialog } from '../../ui/dialogStore';

/** Presses a key where the keyboard sends it: the focused element. */
const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });
const ctrlK = () => press('k', { ctrlKey: true });
const palette = () => screen.queryByRole('dialog', { name: 'Command palette' });
/** The palette moves focus to its input a frame after it opens. */
const nextFrame = () => act(() => new Promise<void>(r => requestAnimationFrame(() => r())));

// jsdom has no layout, so no scrollIntoView for the palette's active row.
Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  // Every request stays pending: nothing reaches a running backend.
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  vi.stubGlobal('EventSource', class { close() {} });
  localStorage.setItem('loom:onboarded', '1');
});

afterEach(() => {
  // The confirm queue lives outside React: an unanswered confirm would open
  // again in the next test's app.
  act(() => { while (getPendingDialog()) popDialog(); });
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Ctrl+K', () => {
  it.each([
    ['an event sheet', () => { press('n'); }, 'dialog', 'New event'],
    ['a confirm', () => { void confirm({ title: 'Delete 2 events?', destructive: true, confirmLabel: 'Delete' }); }, 'alertdialog', 'Delete 2 events?'],
  ] as const)('opens nothing over %s, which keeps the keyboard', async (_, open, role, name) => {
    render(<App />);
    act(open);
    const surface = await screen.findByRole(role, { name });
    const focused = document.activeElement;
    expect(surface).toContainElement(focused as HTMLElement);

    ctrlK();
    await nextFrame();

    expect(palette()).toBeNull();
    expect(document.activeElement).toBe(focused);
  });

  it('opens the palette from a text field, and Ctrl+K or Escape closes it', async () => {
    render(<App />);
    screen.getByRole('searchbox', { name: 'Search' }).focus();

    ctrlK();
    await nextFrame();
    expect(screen.getByRole('combobox', { name: 'Command or search' })).toHaveFocus();

    ctrlK();
    expect(palette()).toBeNull();

    ctrlK();
    expect(palette()).not.toBeNull();
    press('Escape');
    expect(palette()).toBeNull();
  });
});
