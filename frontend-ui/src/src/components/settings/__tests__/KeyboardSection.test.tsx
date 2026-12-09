// "Reset to defaults" throws away every custom shortcut, so it asks first.

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { DialogHost } from '../../ui';
import { saveKeybind, loadKeybinds } from '../../../lib/keybindConfig';
import { KeyboardSection } from '../KeyboardSection';

function renderSection() {
  return render(<><DialogHost /><KeyboardSection /></>);
}

beforeEach(() => {
  localStorage.clear();
  saveKeybind('new_event', { key: 'q', label: 'Q' });
});

describe('KeyboardSection reset', () => {
  it('keeps custom shortcuts when the confirm is cancelled', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Reset all shortcuts?');
    expect(loadKeybinds().new_event.key).toBe('q');

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cancel' })); });
    expect(loadKeybinds().new_event.key).toBe('q');
  });

  it('resets once the user confirms', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }));
    await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reset' })); });
    expect(loadKeybinds().new_event.key).toBe('n');
  });
});
