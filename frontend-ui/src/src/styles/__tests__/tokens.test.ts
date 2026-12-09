import { describe, it, expect } from 'vitest';
import { THEMES, bodyTokens, bodyTokensReevaluated, contrast, readSource, strokeColor, type Theme } from './themeCascade';

const css = readSource('../tokens.css', import.meta.url);

/** Every opaque surface that carries text. */
const SURFACES = ['--bg-app', '--bg-main', '--bg-panel', '--bg-elevated', '--bg-subtle', '--bg-inset'] as const;
/** Translucent states drawn over a surface: a hovered row, the current-item pill. */
const OVERLAYS = ['--bg-hover', '--bg-active'] as const;
const INKS = ['--text-main', '--text-muted', '--text-dim', '--accent-text'] as const;
const SEMANTIC = ['--success', '--warning', '--error', '--info'] as const;

/** `base` is the opaque surface under a translucent `bg`; it defaults to --bg-main. */
type Pair = { fg: string; bg: string; min: number; base?: string; read?: (v: string) => string };
const PAIRS: Pair[] = [
  ...['--accent', '--accent-hover', '--accent-strong', '--error', '--warning'].map(bg => ({ fg: '--text-on-accent', bg, min: 4.5 })),
  ...INKS.flatMap(fg => SURFACES.map(bg => ({ fg, bg, min: 4.5 }))),
  ...INKS.flatMap(fg => OVERLAYS.flatMap(bg => SURFACES.map(base => ({ fg, bg, base, min: 4.5 })))),
  ...['--accent-soft', '--accent-softer'].flatMap(bg => SURFACES.map(base => ({ fg: '--accent-text', bg, base, min: 4.5 }))),
  ...SEMANTIC.flatMap(fg => SURFACES.map(bg => ({ fg, bg, min: 4.5 }))),
  ...SEMANTIC.flatMap(fg => SURFACES.map(base => ({ fg, bg: `${fg}-soft`, base, min: 4.5 }))),
  ...['--bg-main', '--bg-panel', '--bg-elevated'].map(bg => ({ fg: '--focus-ring', bg, min: 3, read: strokeColor })),
  ...SURFACES.map(bg => ({ fg: '--border-control', bg, min: 3 })),
  ...SURFACES.map(bg => ({ fg: '--switch-on', bg, min: 3 })),
  { fg: '--bg-knob', bg: '--switch-on', min: 3 },
  { fg: '--bg-knob', bg: '--border-control', min: 3 },
];

const label = (p: Pair) => `${p.fg} on ${p.bg}${p.base ? ` over ${p.base}` : ''}`;

function ratio(theme: Theme, { fg, bg, base = '--bg-main', read = v => v }: Pair): number {
  const t = bodyTokens(css, theme);
  return contrast(read(t[fg]), t[bg], t[base]);
}

describe('tokens.css contrast, as resolved on <body> in each theme', () => {
  it('prints the figures', () => {
    const rows = PAIRS.map(p => [label(p).padEnd(52), ...THEMES.map(t => ratio(t, p).toFixed(2).padStart(6))].join(' '));
    console.log([`${'pair'.padEnd(52)} ${THEMES.map(t => t.padStart(6)).join(' ')}`, ...rows].join('\n'));
  });

  for (const theme of THEMES) {
    for (const pair of PAIRS) {
      it(`${label(pair)} >= ${pair.min}:1 in ${theme}`, () => {
        expect(ratio(theme, pair)).toBeGreaterThanOrEqual(pair.min);
      });
    }
  }
});

describe('tokens.css derived tokens follow the theme class on <body>', () => {
  for (const theme of THEMES) {
    it(`no var()-built token keeps another theme's value in ${theme}`, () => {
      const seen = bodyTokens(css, theme);
      const expected = bodyTokensReevaluated(css, theme);
      const stale = Object.keys(expected).filter(n => seen[n] !== expected[n]).map(n => `${n}: ${seen[n]} (expected ${expected[n]})`);
      expect(stale).toEqual([]);
    });
  }
});
