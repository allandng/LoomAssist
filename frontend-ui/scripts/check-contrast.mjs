#!/usr/bin/env node
/**
 * WCAG AA gate for styles/tokens.css: 4.5:1 for text, 3:1 for control edges,
 * the switch track and the focus ring.
 *
 *   node frontend-ui/scripts/check-contrast.mjs      (npm run check:contrast in frontend-ui/src)
 *
 * Resolves every token on <body> in dark, light and high contrast, the way the
 * browser does (styles/__tests__/themeCascade.ts), composites each translucent
 * overlay or tint over the surface under it, prints one table per theme and
 * exits 1 when any pair is under its minimum. The pairs are the ones
 * tokens.test.ts runs (styles/__tests__/contrastPairs.ts).
 *
 * Needs Node 22.18 or later, which loads the .ts modules without a build step.
 */
import { readFileSync } from 'node:fs';
import { PAIRS, label, ratio } from '../src/src/styles/__tests__/contrastPairs.ts';
import { THEMES } from '../src/src/styles/__tests__/themeCascade.ts';

const css = readFileSync(new URL('../src/src/styles/tokens.css', import.meta.url), 'utf8');
const NAMES = { dark: 'dark', light: 'light', hc: 'high contrast' };

let failures = 0;
for (const theme of THEMES) {
  const rows = PAIRS.map(pair => ({ pair, value: ratio(css, theme, pair) }));
  const width = Math.max(...rows.map(r => label(r.pair).length));
  const under = rows.filter(r => r.value < r.pair.min);
  failures += under.length;
  console.log(`\n${NAMES[theme]}: ${rows.length} pairs, ${under.length} under the minimum`);
  console.log(`${'pair'.padEnd(width)}  ratio    min  result`);
  for (const { pair, value } of rows) {
    const result = value < pair.min ? 'FAIL' : 'pass';
    console.log(`${label(pair).padEnd(width)}  ${value.toFixed(2).padStart(5)}  ${pair.min.toFixed(1).padStart(5)}  ${result}`);
  }
  const lowest = rows.filter(r => r.pair.min === 4.5).reduce((a, b) => (b.value < a.value ? b : a));
  console.log(`lowest text pair: ${label(lowest.pair)} at ${lowest.value.toFixed(2)}`);
}

console.log(failures ? `\n${failures} pairs under the minimum` : `\nevery pair meets its minimum in ${THEMES.length} themes`);
process.exit(failures ? 1 : 0);
