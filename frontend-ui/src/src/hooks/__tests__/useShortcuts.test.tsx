// A shortcut acts on the page. While a modal surface is open (a sheet or a
// dialog, a confirm or a prompt, the "this date or every date" question) the
// page sits behind it, so a shortcut not marked `force` does not run. The open
// surface keeps every key it handles itself.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMemo } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useShortcuts } from '../useShortcuts';
import { ModalShell } from '../../components/modals/ModalShell';
import { ScopeDialog } from '../../components/calendar/ScopeDialog';
import { DialogHost, confirm } from '../../components/ui';

const snooze = vi.fn();
const palette = vi.fn();

function Shortcuts() {
  useShortcuts(useMemo(() => [
    { key: 'ArrowRight', handler: snooze },
    { key: 'k', ctrl: true, force: true, handler: palette },
  ], []));
  return null;
}

/** Presses a key where the keyboard sends it: the focused element. */
const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });

const question = { title: 'Delete "Standup"?', destructive: true };

beforeEach(() => { snooze.mockClear(); palette.mockClear(); });

describe('useShortcuts', () => {
  it('runs a shortcut on the page', () => {
    render(<Shortcuts />);
    press('ArrowRight');
    expect(snooze).toHaveBeenCalledOnce();
  });

  it('runs nothing behind a confirm', async () => {
    render(<><Shortcuts /><DialogHost /></>);
    act(() => { void confirm({ title: 'Delete 2 events?', destructive: true, confirmLabel: 'Delete' }); });
    await screen.findByRole('alertdialog', { name: 'Delete 2 events?' });
    press('ArrowRight');
    expect(snooze).not.toHaveBeenCalled();
  });

  it('runs nothing behind a sheet', () => {
    render(<><Shortcuts /><ModalShell variant="sheet" title="Edit event" onClose={() => {}}><button>Save</button></ModalShell></>);
    press('ArrowRight');
    expect(snooze).not.toHaveBeenCalled();
  });

  it('still runs a shortcut marked force under a modal', () => {
    render(<><Shortcuts /><ScopeDialog ask={question} onAnswer={() => {}} /></>);
    press('k', { ctrlKey: true });
    expect(palette).toHaveBeenCalledOnce();
  });

  it('leaves the open question its own keys', () => {
    const onAnswer = vi.fn();
    render(<><Shortcuts /><ScopeDialog ask={question} onAnswer={onAnswer} /></>);
    const last = screen.getByRole('button', { name: 'This event' });
    expect(last).toHaveFocus();
    press('Tab');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    press('Escape');
    expect(onAnswer).toHaveBeenCalledWith(null);
  });

  it('runs again once the question closes', () => {
    const { rerender } = render(<><Shortcuts /><ScopeDialog ask={question} onAnswer={() => {}} /></>);
    press('ArrowRight');
    rerender(<Shortcuts />);
    press('ArrowRight');
    expect(snooze).toHaveBeenCalledOnce();
  });
});
