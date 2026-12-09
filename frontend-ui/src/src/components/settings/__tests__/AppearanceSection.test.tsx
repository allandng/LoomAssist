// Appearance shows the theme in force. A change from the command palette (or
// anywhere else that calls applyTheme) moves the selection, and picking a theme
// here applies it through lib/theme.

import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { AppearanceSection } from '../AppearanceSection';
import { applyTheme } from '../../../lib/theme';

beforeEach(() => {
  localStorage.clear();
  document.body.className = '';
});

describe('AppearanceSection theme', () => {
  it('follows a theme applied elsewhere', () => {
    render(<AppearanceSection />);
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked();
    act(() => { applyTheme('high-contrast'); });
    expect(screen.getByRole('radio', { name: 'High contrast' })).toBeChecked();
  });

  it('applies the picked theme with exactly one theme class', () => {
    document.body.classList.add('high-contrast');
    localStorage.setItem('loom-theme', 'high-contrast');
    render(<AppearanceSection />);
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(document.body.classList.contains('light-mode')).toBe(true);
    expect(document.body.classList.contains('high-contrast')).toBe(false);
    expect(localStorage.getItem('loom-theme')).toBe('light');
  });
});
