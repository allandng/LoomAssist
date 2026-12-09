import { describe, it, expect } from 'vitest';
import { THEMES, bodyTokens, bodyTokensReevaluated, contrast, readSource, strokeColor, type Theme } from './themeCascade';

const css = readSource('../tokens.css', import.meta.url);

const SURFACES = ['--bg-app', '--bg-main', '--bg-panel', '--bg-elevated', '--bg-subtle'] as const;

type Pair = { fg: string; bg: string; min: number; read?: (v: string) => string };
const PAIRS: Pair[] = [
  ...['--accent', '--accent-hover', '--accent-strong'].map(bg => ({ fg: '--text-on-accent', bg, min: 4.5 })),
  ...SURFACES.map(bg => ({ fg: '--text-dim', bg, min: 4.5 })),
  ...SURFACES.map(bg => ({ fg: '--text-muted', bg, min: 4.5 })),
  ...SURFACES.map(bg => ({ fg: '--accent-text', bg, min: 4.5 })),
  ...['--bg-main', '--bg-panel', '--bg-elevated'].map(bg => ({ fg: '--focus-ring', bg, min: 3, read: strokeColor })),
];

function ratio(theme: Theme, { fg, bg, read = v => v }: Pair): number {
  const t = bodyTokens(css, theme);
  return contrast(read(t[fg]), t[bg], t['--bg-main']);
}

describe('tokens.css contrast, as resolved on <body> in each theme', () => {
  it('prints the figures', () => {
    const rows = PAIRS.map(p => [`${p.fg} on ${p.bg}`.padEnd(34), ...THEMES.map(t => ratio(t, p).toFixed(2).padStart(6))].join(' '));
    console.log([`${'pair'.padEnd(34)} ${THEMES.map(t => t.padStart(6)).join(' ')}`, ...rows].join('\n'));
  });

  for (const theme of THEMES) {
    for (const pair of PAIRS) {
      it(`${pair.fg} on ${pair.bg} >= ${pair.min}:1 in ${theme}`, () => {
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
