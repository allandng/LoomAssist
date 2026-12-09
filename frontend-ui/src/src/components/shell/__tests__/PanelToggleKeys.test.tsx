import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../../App';
import { confirm } from '../../ui';
import { getPendingDialog, popDialog } from '../../ui/dialogStore';

const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });
const questionMark = () => press('?', { shiftKey: true });
const sheet = () => screen.queryByRole('dialog', { name: 'Keyboard shortcuts' });
const inbox = () => screen.queryByRole('dialog', { name: 'Inbox' });
const settle = () => act(() => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r, 0))));
const focusClose = (surface: HTMLElement) => act(() => { within(surface).getByRole('button', { name: 'Close' }).focus(); });

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  vi.stubGlobal('EventSource', class { close() {} });
  localStorage.setItem('loom:onboarded', '1');
});

afterEach(() => {
  act(() => { while (getPendingDialog()) popDialog(); });
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('a panel key closes its own panel', () => {
  it('? closes the shortcut sheet', async () => {
    render(<App />);
    questionMark();
    await settle();
    focusClose(sheet()!);

    questionMark();

    expect(sheet()).toBeNull();
  });

  it('i types into the inbox field and closes the panel from anywhere else in it', async () => {
    render(<App />);
    press('i');
    await settle();
    expect(screen.getByRole('textbox', { name: 'Capture a thought or task' })).toHaveFocus();

    expect(press('i')).toBe(true);
    expect(inbox()).not.toBeNull();

    focusClose(inbox()!);
    press('i');

    expect(inbox()).toBeNull();
  });

  it('leaves the sheet open under a confirm', async () => {
    render(<App />);
    questionMark();
    await settle();
    focusClose(sheet()!);
    act(() => { void confirm({ title: 'Delete 2 events?', destructive: true, confirmLabel: 'Delete' }); });
    await screen.findByRole('alertdialog', { name: 'Delete 2 events?' });

    questionMark();

    expect(sheet()).not.toBeNull();
    expect(screen.getByRole('alertdialog', { name: 'Delete 2 events?' })).toBeInTheDocument();
  });

  it.each([
    ['an event sheet', () => { press('n'); }, 'dialog', 'New event'],
    ['a confirm', () => { void confirm({ title: 'Delete 2 events?', destructive: true, confirmLabel: 'Delete' }); }, 'alertdialog', 'Delete 2 events?'],
  ] as const)('opens neither panel over %s', async (_, open, role, name) => {
    render(<App />);
    act(open);
    await screen.findByRole(role, { name });

    questionMark();
    press('i');

    expect(sheet()).toBeNull();
    expect(inbox()).toBeNull();
  });
});
