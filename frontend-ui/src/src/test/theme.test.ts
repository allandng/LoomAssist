// One theme applier. The command palette kept its own copy that dropped
// high contrast on every toggle; applyTheme sets exactly one theme's classes,
// saves the choice and tells open views about it.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { applyTheme, readTheme } from '../lib/theme';

const body = () => document.body.classList;

beforeEach(() => {
  localStorage.clear();
  document.body.className = '';
});

describe('applyTheme', () => {
  it('switches between all three themes with exactly one set of classes', () => {
    applyTheme('high-contrast');
    expect(body().contains('high-contrast')).toBe(true);
    expect(body().contains('light-mode')).toBe(false);

    applyTheme('light');
    expect(body().contains('light-mode')).toBe(true);
    expect(body().contains('high-contrast')).toBe(false);

    applyTheme('dark');
    expect(body().contains('light-mode')).toBe(false);
    expect(body().contains('high-contrast')).toBe(false);
  });

  it('keeps unrelated body classes', () => {
    document.body.classList.add('font-dyslexic');
    applyTheme('light');
    expect(body().contains('font-dyslexic')).toBe(true);
  });

  it('saves the choice so the next launch reads it back', () => {
    applyTheme('high-contrast');
    expect(readTheme()).toBe('high-contrast');
    applyTheme('light');
    expect(readTheme()).toBe('light');
  });

  it('announces the change for views that show the current theme', () => {
    const heard = vi.fn();
    window.addEventListener('loom-theme-changed', heard);
    applyTheme('high-contrast');
    window.removeEventListener('loom-theme-changed', heard);
    expect((heard.mock.calls[0][0] as CustomEvent).detail).toEqual({ theme: 'high-contrast' });
  });
});

describe('readTheme', () => {
  it('defaults to dark when nothing or something unknown is saved', () => {
    expect(readTheme()).toBe('dark');
    localStorage.setItem('loom-theme', 'sepia');
    expect(readTheme()).toBe('dark');
  });
});
