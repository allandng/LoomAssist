import { describe, it, expect } from 'vitest';
import { bodyTokensWithClass, readSource } from './themeCascade';

declare const process: { getBuiltinModule(id: 'node:fs'): { readdirSync(path: URL): string[]; existsSync(path: URL): boolean } };
const fs = process.getBuiltinModule('node:fs');

const fontsCss = readSource('../fonts.css', import.meta.url).replace(/\/\*[\s\S]*?\*\//g, '');
const tokensCss = readSource('../tokens.css', import.meta.url);
const licenses = readSource('../fonts/LICENSES.md', import.meta.url);
/** A path beside this file. A variable path keeps Vite from rewriting `new URL()` into a served asset URL. */
const here = (path: string) => new URL(path, import.meta.url);
const fontsDir = here('../fonts/');

const faces = [...fontsCss.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => ({
  family: /font-family\s*:\s*['"]?([^;'"]+)/.exec(m[1])?.[1],
  urls: [...m[1].matchAll(/url\(\s*['"]?([^'")]+)/g)].map(u => u[1]),
}));
const declaredFiles = faces.flatMap(f => f.urls);
const shipped = fs.readdirSync(fontsDir).filter(name => name.endsWith('.woff2'));

/** The first family in a font stack, without quotes. */
const firstFamily = (stack: string) => stack.split(',')[0].trim().replace(/^['"]|['"]$/g, '');

describe('fonts.css loads every face from styles/fonts', () => {
  it('declares only local files, each one on disk', () => {
    expect(declaredFiles.length).toBeGreaterThan(0);
    for (const url of declaredFiles) {
      expect(url).toMatch(/^\.\/fonts\/[\w.-]+\.woff2$/);
      expect(fs.existsSync(new URL(url, here('../fonts.css')))).toBe(true);
    }
  });

  it('declares every font file that ships, and LICENSES.md lists each one', () => {
    expect(declaredFiles.map(u => u.replace('./fonts/', '')).sort()).toEqual([...shipped].sort());
    for (const file of shipped) expect(licenses).toContain(`\`${file}\``);
  });

  it('declares OpenDyslexic at 400 and 700, normal and italic', () => {
    const od = faces.filter(f => f.family === 'OpenDyslexic').flatMap(f => f.urls);
    expect(od.sort()).toEqual([
      './fonts/opendyslexic-latin-400-italic.woff2',
      './fonts/opendyslexic-latin-400-normal.woff2',
      './fonts/opendyslexic-latin-700-italic.woff2',
      './fonts/opendyslexic-latin-700-normal.woff2',
    ]);
  });

  // The files report a 1.82em glyph box. One-line boxes at the leading tokens
  // (1.2 to 1.5) cut it, so every face declares the 1.30em box of the sans.
  it('gives every OpenDyslexic face a 1.30em glyph box', () => {
    const blocks = [...fontsCss.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => m[1]).filter(b => b.includes('OpenDyslexic'));
    expect(blocks).toHaveLength(4);
    for (const b of blocks) {
      expect(b).toMatch(/ascent-override:\s*100%/);
      expect(b).toMatch(/descent-override:\s*30%/);
      expect(b).toMatch(/line-gap-override:\s*0%/);
    }
  });
});

describe('body.font-dyslexic', () => {
  it('moves the sans, display, reading and numeric roles to OpenDyslexic', () => {
    const t = bodyTokensWithClass(tokensCss, 'font-dyslexic');
    for (const role of ['--font-sans', '--font-display', '--font-reading', '--font-numeric']) {
      expect(firstFamily(t[role]), role).toBe('OpenDyslexic');
    }
  });

  it('keeps the mono role on JetBrains Mono for machine strings', () => {
    expect(firstFamily(bodyTokensWithClass(tokensCss, 'font-dyslexic')['--font-mono'])).toBe('JetBrains Mono');
  });
});
