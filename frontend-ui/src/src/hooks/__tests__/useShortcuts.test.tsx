// A shortcut acts on the page. While a modal surface is open (a sheet or a
// dialog, a confirm or a prompt, the "this date or every date" question) the
// page sits behind it, so a shortcut not marked `force` does not run. The open
// surface keeps every key it handles itself. A focused control keeps the keys
// it acts on, and every other key still reaches the page.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMemo, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useShortcuts } from '../useShortcuts';
import { ModalShell } from '../../components/modals/ModalShell';
import { ScopeDialog } from '../../components/calendar/ScopeDialog';
import { DialogHost, Segmented, confirm } from '../../components/ui';

const snooze = vi.fn();
const palette = vi.fn();
const monthView = vi.fn();
const startTimer = vi.fn();
const openSelected = vi.fn();

function Shortcuts() {
  useShortcuts(useMemo(() => [
    { key: 'ArrowRight', handler: snooze },
    { key: 'k', ctrl: true, force: true, handler: palette },
    { key: '1', handler: monthView },
    { key: ' ', handler: startTimer },
    { key: 'Enter', handler: openSelected },
  ], []));
  return null;
}

/** Presses a key where the keyboard sends it: the focused element. */
const press = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(document.activeElement ?? document.body, { key, ...init });

/** Clicks a control the way a pointer does, which also focuses it. */
function clickInto(el: HTMLElement) {
  act(() => { el.focus(); });
  fireEvent.click(el);
}

const question = { title: 'Delete "Standup"?', destructive: true };

beforeEach(() => { vi.clearAllMocks(); });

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

describe('useShortcuts with a control focused', () => {
  it('runs a shortcut after a checkbox is ticked', () => {
    render(<><Shortcuts /><input type="checkbox" aria-label="Show Fitness" /></>);
    const box = screen.getByRole('checkbox', { name: 'Show Fitness' });
    clickInto(box);
    expect(box).toBeChecked();
    expect(box).toHaveFocus();

    press('1');
    expect(monthView).toHaveBeenCalledOnce();
  });

  it('leaves Space to a focused checkbox', () => {
    render(<><Shortcuts /><input type="checkbox" aria-label="Show Fitness" /></>);
    clickInto(screen.getByRole('checkbox', { name: 'Show Fitness' }));
    press(' ');
    expect(startTimer).not.toHaveBeenCalled();
  });

  it('leaves Enter and Space to a focused button and runs its other keys', () => {
    render(<><Shortcuts /><button type="button">Today</button></>);
    clickInto(screen.getByRole('button', { name: 'Today' }));
    press('Enter');
    press(' ');
    expect(openSelected).not.toHaveBeenCalled();
    expect(startTimer).not.toHaveBeenCalled();

    press('1');
    expect(monthView).toHaveBeenCalledOnce();
  });

  it('runs nothing while typing in a text field, except a shortcut marked force', () => {
    render(<><Shortcuts /><input type="text" aria-label="Event title" /></>);
    clickInto(screen.getByRole('textbox', { name: 'Event title' }));
    press('1');
    press(' ');
    press('ArrowRight');
    expect(monthView).not.toHaveBeenCalled();
    expect(startTimer).not.toHaveBeenCalled();
    expect(snooze).not.toHaveBeenCalled();

    press('k', { ctrlKey: true });
    expect(palette).toHaveBeenCalledOnce();
  });

  it('leaves the arrows to a focused view switcher and runs its other keys', () => {
    function ViewSwitcher() {
      const [view, setView] = useState('Week');
      const options = ['Month', 'Week', 'Day'].map(v => ({ value: v, label: v }));
      return <Segmented value={view} options={options} onChange={setView} aria-label="Calendar view" />;
    }
    render(<><Shortcuts /><ViewSwitcher /></>);
    clickInto(screen.getByRole('radio', { name: 'Week' }));

    press('ArrowRight');
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
    expect(snooze).not.toHaveBeenCalled();

    press('1');
    expect(monthView).toHaveBeenCalledOnce();
  });

  it('runs a page binding of a key the shell binds too', () => {
    const goToFocus = vi.fn();
    const fullScreen = vi.fn();
    function Shell() { useShortcuts(useMemo(() => [{ key: 'f', handler: goToFocus }], [])); return null; }
    function FocusPage() { useShortcuts(useMemo(() => [{ key: 'f', handler: fullScreen }], [])); return null; }
    render(<><Shell /><FocusPage /></>);

    press('f');
    expect(goToFocus).toHaveBeenCalledOnce();
    expect(fullScreen).toHaveBeenCalledOnce();
  });
});
