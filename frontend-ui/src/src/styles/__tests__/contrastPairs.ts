/**
 * The WCAG pairs tokens.css must meet in every theme. tokens.test.ts runs them
 * under Vitest and frontend-ui/scripts/check-contrast.mjs runs them as a
 * standalone gate, so the two cannot check different pairs.
 *
 * The `.ts` import extension lets Node load this file directly.
 */
import { bodyTokens, contrast, strokeColor, type Theme } from './themeCascade.ts';

/** Every opaque surface that carries text. */
export const SURFACES = ['--bg-app', '--bg-main', '--bg-panel', '--bg-elevated', '--bg-subtle', '--bg-inset'] as const;
/** Translucent states drawn over a surface: a hovered row, the current-item pill. */
export const OVERLAYS = ['--bg-hover', '--bg-active'] as const;
/** Every token the kit sets as text, each with the soft tints it sits on. */
const TEXT: Record<string, string[]> = {
  '--text-main': [],
  '--text-muted': [],
  '--text-dim': [],
  '--accent-text': ['--accent-soft', '--accent-softer'],
  '--success': ['--success-soft'],
  '--warning': ['--warning-soft'],
  '--error': ['--error-soft'],
  '--info': ['--info-soft'],
};
/** Fills that carry --text-on-accent: the accent states, and the danger and warning buttons. */
const ACCENT_FILLS = ['--accent', '--accent-hover', '--accent-strong', '--error', '--warning'];

/** `base` is the opaque surface under a translucent `bg`; it defaults to --bg-main. */
export type Pair = { fg: string; bg: string; min: number; base?: string; read?: (v: string) => string };

const inks = Object.keys(TEXT);
export const PAIRS: Pair[] = [
  ...ACCENT_FILLS.map(bg => ({ fg: '--text-on-accent', bg, min: 4.5 })),
  ...inks.flatMap(fg => SURFACES.map(bg => ({ fg, bg, min: 4.5 }))),
  ...inks.flatMap(fg => OVERLAYS.flatMap(bg => SURFACES.map(base => ({ fg, bg, base, min: 4.5 })))),
  ...inks.flatMap(fg => TEXT[fg].flatMap(bg => SURFACES.map(base => ({ fg, bg, base, min: 4.5 })))),
  ...SURFACES.map(bg => ({ fg: '--focus-ring', bg, min: 3, read: strokeColor })),
  ...SURFACES.map(bg => ({ fg: '--border-control', bg, min: 3 })),
  ...SURFACES.map(bg => ({ fg: '--switch-on', bg, min: 3 })),
  { fg: '--bg-knob', bg: '--switch-on', min: 3 },
  { fg: '--bg-knob', bg: '--border-control', min: 3 },
];

export const label = (p: Pair) => `${p.fg} on ${p.bg}${p.base ? ` over ${p.base}` : ''}`;

export function ratio(css: string, theme: Theme, { fg, bg, base = '--bg-main', read = v => v }: Pair): number {
  const t = bodyTokens(css, theme);
  return contrast(read(t[fg]), t[bg], t[base]);
}
