import source from '../styles/tokens.css?raw';

/**
 * Every custom property tokens.css declares, in source order, with its first
 * declared value. The sheets list tokens from here, so a tokens.css that adds
 * or drops a step shows up on the page with no edit to the specimen.
 */
const declared = new Map<string, string>();
for (const m of source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
  if (!declared.has(m[1])) declared.set(m[1], m[2].trim());
}

export function tokenNames(prefix: string): string[] {
  return [...declared.keys()].filter(n => n.startsWith(prefix));
}

/** A declared length in px; rem counts as 16px. */
function declaredPx(name: string): number {
  const value = declared.get(name) ?? '';
  return parseFloat(value) * (value.endsWith('rem') ? 16 : 1);
}

/** The font-size steps, smallest first: `--text-*` tokens whose value is a length. The others are ink colors. */
export const TEXT_STEPS = tokenNames('--text-')
  .filter(n => /^[\d.]+(px|rem)$/.test(declared.get(n) ?? ''))
  .sort((a, b) => declaredPx(a) - declaredPx(b));

/** The body step and the step above it. */
export const BODY_STEP = '--text-base';
export const STEP_UP = TEXT_STEPS[TEXT_STEPS.indexOf(BODY_STEP) + 1] ?? BODY_STEP;

/** The value a token resolves to under the theme class on <body>. */
export function tokenValue(name: string): string {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}

/** `var(--x)` for an inline style that carries a token picked at runtime. */
export const v = (name: string) => `var(${name})`;
