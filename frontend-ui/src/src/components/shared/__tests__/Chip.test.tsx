import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Chip } from '../Chip';
import { TIMELINE_PALETTE } from '../../../lib/colors';
import { THEMES, bodyTokens, contrast, readSource, withTokens } from '../../../styles/__tests__/themeCascade';

const css = readSource('../../../styles/tokens.css', import.meta.url);
const SURFACES = ['--bg-app', '--bg-main', '--bg-panel', '--bg-elevated', '--bg-subtle', '--bg-inset'];

/** The color and background a Chip writes inline for `hue`, as the browser gets them. */
function chipStyle(hue: string): { color: string; background: string } {
  const { container } = render(<Chip color={hue}>Label</Chip>);
  const style = (container.firstChild as HTMLElement).style;
  return { color: style.getPropertyValue('color'), background: style.getPropertyValue('background') };
}

/** Lowest ratio of the chip's text on its tint over every surface in every theme. */
function lowestRatio(hue: string): { ratio: number; where: string } {
  const { color, background } = chipStyle(hue);
  let lowest = { ratio: Infinity, where: '' };
  for (const theme of THEMES) {
    const tokens = bodyTokens(css, theme);
    for (const surface of SURFACES) {
      const ratio = contrast(withTokens(color, tokens), withTokens(background, tokens), tokens[surface]);
      if (ratio < lowest.ratio) lowest = { ratio, where: `${theme} on ${surface}` };
    }
  }
  return lowest;
}

describe('Chip with a timeline color', () => {
  it('writes a text color and a tint, both drawn from the hue', () => {
    // jsdom keeps a hex beside var() and serializes it as rgb() elsewhere.
    const hue = /#10B981|rgb\(16, 185, 129\)/i;
    const { color, background } = chipStyle('#10B981');
    expect(color).toMatch(hue);
    expect(color).toContain('var(--text-main)');
    expect(background).toMatch(hue);
  });

  for (const hue of TIMELINE_PALETTE) {
    it(`${hue} text is at least 4.5:1 on its tint over every surface in dark, light and high contrast`, () => {
      const { ratio, where } = lowestRatio(hue);
      expect(ratio, where).toBeGreaterThanOrEqual(4.5);
    });
  }

  for (const hue of ['#FFFFFF', '#000000', '#FFFF00', '#00FFFF']) {
    it(`a picked ${hue} also keeps 4.5:1`, () => {
      const { ratio, where } = lowestRatio(hue);
      expect(ratio, where).toBeGreaterThanOrEqual(4.5);
    });
  }
});
