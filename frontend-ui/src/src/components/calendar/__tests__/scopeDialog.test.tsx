import { describe, expect, it } from 'vitest';
import { useEffect } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ScopeAsk } from '../ScopeDialog';
import { useScopeDialog } from '../useScopeDialog';
import type { RecurrenceScope } from '../recurrenceEdit';

type Ask = (a: ScopeAsk) => Promise<RecurrenceScope | null>;

function Harness({ onReady }: { onReady: (ask: Ask) => void }) {
  const [askScope, dialog] = useScopeDialog();
  useEffect(() => onReady(askScope), [askScope, onReady]);
  return <>{dialog}</>;
}

function open(a: ScopeAsk) {
  let ask: Ask = async () => null;
  render(<Harness onReady={fn => { ask = fn; }} />);
  let answer: Promise<RecurrenceScope | null> = Promise.resolve(null);
  act(() => { answer = ask(a); });
  return { answer: () => answer };
}

const move: ScopeAsk = { title: 'Move "Standup"?', description: 'It repeats on weekdays.' };

describe('ScopeDialog', () => {
  it('names itself, explains the choice and focuses the safest answer', () => {
    open(move);
    const dlg = screen.getByRole('alertdialog', { name: 'Move "Standup"?' });
    expect(dlg).toHaveAccessibleDescription('It repeats on weekdays.');
    expect(screen.getByRole('button', { name: 'This event' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'All events' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
  });

  it('resolves with the chosen scope', async () => {
    const { answer } = open(move);
    fireEvent.click(screen.getByRole('button', { name: 'All events' }));
    await expect(answer()).resolves.toBe('all');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('Escape cancels', async () => {
    const { answer } = open(move);
    fireEvent.keyDown(document, { key: 'Escape' });
    await expect(answer()).resolves.toBeNull();
  });

  it('when every date can\'t move the same way, "All events" is off and says why', () => {
    open({ ...move, allUnavailable: 'Some dates would cross midnight.' });
    expect(screen.getByRole('button', { name: 'All events' })).toBeDisabled();
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('It repeats on weekdays. Some dates would cross midnight.');
  });
});
