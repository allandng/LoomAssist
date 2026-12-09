import { describe, it, expect } from 'vitest';
import { THEMES, bodyTokens, bodyTokensReevaluated, readSource } from './themeCascade';
import { PAIRS, label, ratio } from './contrastPairs';

const css = readSource('../tokens.css', import.meta.url);

describe('tokens.css contrast, as resolved on <body> in each theme', () => {
  it('prints the figures', () => {
    const rows = PAIRS.map(p => [label(p).padEnd(52), ...THEMES.map(t => ratio(css, t, p).toFixed(2).padStart(6))].join(' '));
    console.log([`${'pair'.padEnd(52)} ${THEMES.map(t => t.padStart(6)).join(' ')}`, ...rows].join('\n'));
  });

  for (const theme of THEMES) {
    for (const pair of PAIRS) {
      it(`${label(pair)} >= ${pair.min}:1 in ${theme}`, () => {
        expect(ratio(css, theme, pair)).toBeGreaterThanOrEqual(pair.min);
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
