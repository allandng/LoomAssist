/**
 * The only place the theme is applied. applyTheme sets the body classes for
 * exactly one theme, saves the choice and fires THEME_CHANGED_EVENT
 * (detail: { theme }) so an open Settings view can follow a change made from
 * the command palette.
 */

export type Theme = 'dark' | 'light' | 'high-contrast';

export const THEME_CHANGED_EVENT = 'loom-theme-changed';

const THEME_KEY = 'loom-theme';

/** The saved theme, dark when nothing valid is saved. */
export function readTheme(): Theme {
  const v = localStorage.getItem(THEME_KEY);
  return v === 'light' || v === 'high-contrast' ? v : 'dark';
}

export function applyTheme(theme: Theme): void {
  document.body.classList.toggle('light-mode', theme === 'light');
  document.body.classList.toggle('high-contrast', theme === 'high-contrast');
  localStorage.setItem(THEME_KEY, theme);
  window.dispatchEvent(new CustomEvent(THEME_CHANGED_EVENT, { detail: { theme } }));
}
