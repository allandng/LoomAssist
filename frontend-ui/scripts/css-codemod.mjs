#!/usr/bin/env node
/**
 * Apply one named rewrite to every matching file under frontend-ui/src/src.
 *
 *   node frontend-ui/scripts/css-codemod.mjs <name>           rewrite the files, print what changed
 *   node frontend-ui/scripts/css-codemod.mjs <name> --check   exit 1 when a file still holds a match
 *   node frontend-ui/scripts/css-codemod.mjs --list           print the codemods
 *
 * A codemod is a list of regex replacements and the file extensions it reads.
 * Running one twice changes nothing the second time. Exit 2 on a usage error.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/src');

const CODEMODS = {
  'size-tokens': {
    about: 'control and row heights leave the --space- group: --space-control-sm|md|lg to --control-h-sm|md|lg, --space-row to --row-h',
    extensions: ['.css', '.ts', '.tsx'],
    rewrites: [
      [/--space-control-(sm|md|lg)(?![\w-])/g, '--control-h-$1'],
      [/--space-row(?![\w-])/g, '--row-h'],
    ],
  },
  'weight-650': {
    about: 'font-weight 650 to 600: no bundled face draws 650, so the browser picked the next heavier weight',
    extensions: ['.css'],
    rewrites: [[/(font-weight\s*:\s*)650(?!\d)/g, '$1600']],
  },
};

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : walk(path);
    return [path];
  });
}

function run(name, check) {
  const { extensions, rewrites } = CODEMODS[name];
  let total = 0;
  for (const path of walk(ROOT).filter(p => extensions.includes(extname(p))).sort()) {
    const before = readFileSync(path, 'utf8');
    let count = 0;
    const after = rewrites.reduce((text, [pattern, to]) => {
      count += text.match(pattern)?.length ?? 0;
      return text.replace(pattern, to);
    }, before);
    if (!count) continue;
    total += count;
    console.log(`${relative(ROOT, path).replaceAll('\\', '/')}: ${count}`);
    if (!check) writeFileSync(path, after, 'utf8');
  }
  const verb = check ? 'left to rewrite' : 'rewritten';
  console.log(`${name}: ${total} ${verb}`);
  return check && total ? 1 : 0;
}

const [name, flag] = process.argv.slice(2);
if (name === '--list') {
  for (const [key, mod] of Object.entries(CODEMODS)) console.log(`${key}  ${mod.about}`);
  process.exit(0);
}
if (!(name in CODEMODS) || (flag && flag !== '--check')) {
  console.error(`usage: css-codemod.mjs <${Object.keys(CODEMODS).join('|')}> [--check] | --list`);
  process.exit(2);
}
process.exit(run(name, flag === '--check'));
