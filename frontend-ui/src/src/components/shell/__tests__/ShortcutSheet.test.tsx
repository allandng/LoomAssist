// The fixed rows of the shortcut sheet use the platform's key names. Off Mac
// that is Ctrl, Shift, Backspace and Enter, one key per cap, and each
// alternative combination reads on its own.

import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ShortcutSheet } from '../ShortcutSheet';

function keysOf(description: string): string[][] {
  const row = screen.getByText(description).closest('li')!;
  return within(row).getAllByTestId('combo').map(c => Array.from(c.querySelectorAll('kbd')).map(k => k.textContent ?? ''));
}

describe('ShortcutSheet fixed rows off Mac', () => {
  it('splits undo and redo into their own Ctrl combinations', () => {
    render(<MemoryRouter><ShortcutSheet onClose={() => {}} /></MemoryRouter>);
    expect(keysOf('Undo / redo')).toEqual([['Ctrl', 'Z'], ['Ctrl', 'Shift', 'Z']]);
    expect(keysOf('Move selected event')).toEqual([['Ctrl', '←'], ['Ctrl', '→']]);
  });

  it('names Backspace and Enter', () => {
    render(<MemoryRouter><ShortcutSheet onClose={() => {}} /></MemoryRouter>);
    expect(keysOf('Delete selected (alias)')).toEqual([['Backspace']]);
    expect(keysOf('Open the selected event')).toEqual([['Enter']]);
  });
});
