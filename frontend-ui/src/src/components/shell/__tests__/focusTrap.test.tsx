// The shortcut sheet, jump-to-date and the disconnect dialog are aria-modal.
// Tab and Shift+Tab wrap inside them instead of walking into the page behind.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ShortcutSheet } from '../ShortcutSheet';
import { JumpToDate } from '../JumpToDate';
import { DisconnectDialog } from '../../settings/DisconnectDialog';

vi.mock('../../../api', () => ({ parseDateTime: vi.fn() }));

function wraps(dialog: HTMLElement, first: HTMLElement, last: HTMLElement) {
  last.focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
  expect(document.activeElement).toBe(first);
  expect(dialog.contains(document.activeElement)).toBe(true);

  first.focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(last);
}

describe('modal focus trap', () => {
  it('wraps inside the shortcut sheet', () => {
    render(<MemoryRouter><ShortcutSheet onClose={() => {}} /></MemoryRouter>);
    wraps(
      screen.getByRole('dialog', { name: 'Keyboard shortcuts' }),
      screen.getByRole('textbox', { name: 'Filter shortcuts' }),
      screen.getByRole('button', { name: /Rebind in Settings/ }),
    );
  });

  it('wraps inside jump to date', () => {
    render(<JumpToDate onPick={() => {}} onClose={() => {}} />);
    wraps(
      screen.getByRole('dialog', { name: 'Jump to date' }),
      screen.getByRole('button', { name: 'Close' }),
      screen.getByRole('button', { name: 'Go' }),
    );
  });

  it('wraps inside the disconnect dialog', () => {
    render(
      <DisconnectDialog
        connectionName="Google"
        timelines={[{ id: 1, name: 'Work' }]}
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    );
    const dialog = screen.getByRole('alertdialog');
    const buttons = Array.from(dialog.querySelectorAll('button'));
    wraps(dialog, screen.getByRole('combobox', { name: 'What to do with Work' }), buttons[buttons.length - 1]!);
  });
});
