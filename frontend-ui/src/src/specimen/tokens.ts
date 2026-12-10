import source from '../styles/tokens.css?raw';

const declared = new Map<string, string>();
for (const m of source.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
  if (!declared.has(m[1])) declared.set(m[1], m[2].trim());
}

export function tokenNames(prefix: string): string[] {
  return [...declared.keys()].filter(n => n.startsWith(prefix));
}

function declaredPx(name: string): number {
  const value = declared.get(name) ?? '';
  return parseFloat(value) * (value.endsWith('rem') ? 16 : 1);
}

export const TEXT_STEPS = tokenNames('--text-')
  .filter(n => /^[\d.]+(px|rem)$/.test(declared.get(n) ?? ''))
  .sort((a, b) => declaredPx(a) - declaredPx(b));

export const BODY_STEP = '--text-base';
export const STEP_UP = TEXT_STEPS[TEXT_STEPS.indexOf(BODY_STEP) + 1] ?? BODY_STEP;

export function tokenValue(name: string): string {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}

export const v = (name: string) => `var(${name})`;
