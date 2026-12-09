/**
 * Resolves tokens.css the way a browser does for <html> and <body>, so a test
 * can read the value a component under <body> actually gets in each theme.
 *
 * The theme class sits on <body>. A custom property is inherited as its
 * computed value, with var() already substituted on the element that declared
 * it. A :root token built from var() therefore keeps the dark value unless a
 * rule matching <body> declares it again.
 */

declare const process: { getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } };

/** Source text of a stylesheet. Vitest serves `?raw` CSS imports as an empty string. */
export function readSource(path: string, from: string): string {
  return process.getBuiltinModule('node:fs').readFileSync(new URL(path, from), 'utf8');
}

export type Theme = 'dark' | 'light' | 'hc';
export const THEMES: Theme[] = ['dark', 'light', 'hc'];
const THEME_CLASS: Record<Theme, string | null> = { dark: null, light: 'light-mode', hc: 'high-contrast' };

type Props = Record<string, string>;
type Rule = { element: 'html' | 'body'; bodyClass: string | null; specificity: number; order: number; decls: [string, string][] };

function parseRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let order = 0;
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls = m[2]
      .split(';')
      .map(d => d.trim())
      .filter(d => d.startsWith('--'))
      .map(d => {
        const i = d.indexOf(':');
        return [d.slice(0, i).trim(), d.slice(i + 1).trim()] as [string, string];
      });
    for (const raw of m[1].split(',')) {
      const sel = raw.trim();
      const body = /^body(?:\.([\w-]+))?$/.exec(sel);
      if (sel === ':root') rules.push({ element: 'html', bodyClass: null, specificity: 10, order: order++, decls });
      else if (sel === 'html') rules.push({ element: 'html', bodyClass: null, specificity: 1, order: order++, decls });
      else if (body) rules.push({ element: 'body', bodyClass: body[1] ?? null, specificity: body[1] ? 11 : 1, order: order++, decls });
    }
  }
  return rules;
}

function declared(rules: Rule[], element: 'html' | 'body', cls: string | null): Props {
  const out: Props = {};
  rules
    .filter(r => r.element === element && (r.bodyClass === null || r.bodyClass === cls))
    .sort((a, b) => a.specificity - b.specificity || a.order - b.order)
    .forEach(r => r.decls.forEach(([n, v]) => { out[n] = v; }));
  return out;
}

/** Substitute var() against `own` (this element's declarations), then `inherited` (already var-free). */
function computeElement(own: Props, inherited: Props): Props {
  const done: Props = { ...inherited };
  const resolve = (name: string, stack: string[]): string => {
    if (!(name in own)) return inherited[name] ?? '';
    if (stack.includes(name)) throw new Error(`var() cycle: ${[...stack, name].join(' -> ')}`);
    return substitute(own[name], [...stack, name]);
  };
  const substitute = (value: string, stack: string[]): string =>
    value.replace(/var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)/g, (_, ref: string) => resolve(ref, stack));
  for (const name of Object.keys(own)) done[name] = resolve(name, []);
  return done;
}

/** Custom properties as computed on <body> (what every component inherits) for a theme. */
export function bodyTokens(css: string, theme: Theme): Props {
  const rules = parseRules(css);
  const html = computeElement(declared(rules, 'html', null), {});
  return computeElement(declared(rules, 'body', THEME_CLASS[theme]), html);
}

/**
 * The value a token would have if its winning declaration were evaluated on <body>
 * itself. Equal to bodyTokens() for every token exactly when no var()-built token
 * leaks a value from another theme.
 */
export function bodyTokensReevaluated(css: string, theme: Theme): Props {
  const rules = parseRules(css);
  const own = { ...declared(rules, 'html', null), ...declared(rules, 'body', THEME_CLASS[theme]) };
  return computeElement(own, {});
}

/** A component's declared value with its var() references filled from `tokens`. */
export function withTokens(value: string, tokens: Props): string {
  return value.replace(/var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)/g, (_, ref: string) => tokens[ref] ?? '');
}

/* ── Color math (sRGB, WCAG 2.x) ─────────────────────────────────────────── */

export type Rgba = { r: number; g: number; b: number; a: number };

export function parseColor(value: string): Rgba {
  const v = value.trim();
  if (v === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map(c => c + c).join('') : hex[1];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(v);
  if (rgb) return { r: +rgb[1], g: +rgb[2], b: +rgb[3], a: rgb[4] === undefined ? 1 : +rgb[4] };
  const mix = /^color-mix\(\s*in srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+?)\s*\)$/.exec(v);
  if (mix) return mixSrgb(parseColor(mix[1]), parseColor(mix[3]), +mix[2] / 100);
  throw new Error(`unparsed color: ${value}`);
}

/** color-mix(in srgb, a p, b) with premultiplied alpha, as CSS Color 5 specifies. */
function mixSrgb(a: Rgba, b: Rgba, p: number): Rgba {
  const alpha = a.a * p + b.a * (1 - p);
  if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const ch = (x: number, y: number) => (x * a.a * p + y * b.a * (1 - p)) / alpha;
  return { r: ch(a.r, b.r), g: ch(a.g, b.g), b: ch(a.b, b.b), a: alpha };
}

/** Paint `fg` over an opaque `bg`. */
export function over(fg: Rgba, bg: Rgba): Rgba {
  const ch = (x: number, y: number) => x * fg.a + y * (1 - fg.a);
  return { r: ch(fg.r, bg.r), g: ch(fg.g, bg.g), b: ch(fg.b, bg.b), a: 1 };
}

function luminance({ r, g, b }: Rgba): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast of a possibly translucent `fg` drawn on a possibly translucent `bg` over `base`. */
export function contrast(fg: string, bg: string, base = bg): number {
  const ground = over(parseColor(bg), over(parseColor(base), { r: 0, g: 0, b: 0, a: 1 }));
  const ink = over(parseColor(fg), ground);
  const [hi, lo] = [luminance(ink), luminance(ground)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The color inside a border/outline shorthand such as `2px solid #7B7EF6`. */
export function strokeColor(shorthand: string): string {
  const m = /(#[0-9a-f]{3,6}|rgba?\([^)]*\)|color-mix\(.*\))\s*$/i.exec(shorthand.trim());
  if (!m) throw new Error(`no color in: ${shorthand}`);
  return m[1];
}
