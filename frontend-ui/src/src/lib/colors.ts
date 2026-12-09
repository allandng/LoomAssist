/**
 * Single source of truth for timeline color defaults and tinting.
 *
 * Replaces six divergent `'#6366F1'` fallbacks scattered across the app and the
 * `` `${color}22` `` hex-suffix alpha hack (which silently breaks on any color
 * that isn't a 6-digit hex). `tint()` uses `color-mix`, which works for every
 * CSS color and, when the base is a themed token, follows light/dark mode.
 */

export const DEFAULT_TIMELINE_COLOR = '#6366F1';

/** Timeline swatch palette — must match the `--tl-*` tokens in tokens.css. */
export const TIMELINE_PALETTE = [
  '#6366F1', // school
  '#10B981', // work
  '#F59E0B', // personal
  '#EC4899', // health
  '#06B6D4', // family
  '#8B5CF6', // errands
  '#EF4444', // (extra)
];

/**
 * Mix `color` `pct`% over `base` (default transparent → a soft translucent tint).
 * Pass a token like `var(--bg-panel)` as `base` for an opaque themed surface.
 */
export const tint = (color: string, pct: number, base = 'transparent'): string =>
  `color-mix(in srgb, ${color} ${pct}%, ${base})`;

/**
 * Ink for text or a glyph on a caller-picked fill (a timeline or habit color):
 * the `--ink-on-light` or `--ink-on-dark` token, whichever contrasts more.
 * Hex fills only; anything else returns undefined so the caller's CSS default applies.
 */
export function inkOn(color: string): string | undefined {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color.trim());
  if (!m) return undefined;
  const hex = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? 'var(--ink-on-light)' : 'var(--ink-on-dark)';
}
