import { applyTheme, readTheme, type Theme } from '../lib/theme';

const THEMES: readonly Theme[] = ['dark', 'light', 'high-contrast'];

/**
 * Sets the theme and font classes on <body> before the first render.
 * `?theme=dark|light|high-contrast` and `?dyslexic=1` win and are never stored,
 * so a headless screenshot needs no storage. Without them, or with a value this
 * does not know, the page reads storage under the app's keys.
 */
export function applyDisplay(search: string): void {
  const params = new URLSearchParams(search);
  const theme = THEMES.find(t => t === params.get('theme'));
  if (theme) {
    // applyTheme also stores the theme, so an override sets its two classes alone (lib/theme.ts:13-14).
    document.body.classList.toggle('light-mode', theme === 'light');
    document.body.classList.toggle('high-contrast', theme === 'high-contrast');
  } else {
    applyTheme(readTheme());
  }
  // App.tsx sets this class inline at module load and exports no helper for it, so this is the same test.
  const dyslexic = params.get('dyslexic') === '1' || localStorage.getItem('loom_font_dyslexic') === 'true';
  document.body.classList.toggle('font-dyslexic', dyslexic);
}
