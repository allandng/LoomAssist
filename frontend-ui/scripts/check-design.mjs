#!/usr/bin/env node
/**
 * Run every design check and exit 1 when any of them fails.
 *
 *   node frontend-ui/scripts/check-design.mjs      (npm run check:design in frontend-ui/src)
 *
 * The checks: the drift scan (drift_scan.py), the --check of the four design
 * record generators in frontend-ui/docs/design, the size-tokens codemod
 * --check, and the contrast gate. Each runs even when an earlier one fails,
 * and a summary names the ones that failed.
 *
 * The Python steps need Python 3.11 or later: $PYTHON when it is set, else
 * the first of python3, python and py -3 that is new enough. Exit 2 when none is.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../..');
const DESIGN = 'frontend-ui/docs/design';

const STEPS = [
  ['drift scan', 'python', ['frontend-ui/scripts/drift_scan.py']],
  ['tokens.json', 'python', [`${DESIGN}/export_tokens.py`, '--check']],
  ['components.md', 'python', [`${DESIGN}/components_inventory.py`, '--check']],
  ['usage.md', 'python', [`${DESIGN}/usage_report.py`, '--check']],
  ['drift-baseline.md', 'python', [`${DESIGN}/drift_measure.py`, '--check']],
  ['size tokens', 'node', ['frontend-ui/scripts/css-codemod.mjs', 'size-tokens', '--check']],
  ['contrast', 'node', ['frontend-ui/scripts/check-contrast.mjs']],
];

function findPython() {
  const candidates = process.env.PYTHON ? [[process.env.PYTHON]] : [['python3'], ['python'], ['py', '-3']];
  const probe = 'import sys; sys.exit(sys.version_info < (3, 11))';
  return candidates.find(([cmd, ...pre]) => spawnSync(cmd, [...pre, '-c', probe], { stdio: 'ignore' }).status === 0);
}

const python = findPython();
if (!python) {
  console.error('check:design needs Python 3.11 or later: set PYTHON to its path');
  process.exit(2);
}

const failed = [];
for (const [name, runner, args] of STEPS) {
  console.log(`\n== ${name}`);
  const [cmd, ...pre] = runner === 'python' ? [...python, '-I', '-X', 'utf8'] : [process.execPath];
  const { status } = spawnSync(cmd, [...pre, ...args], { cwd: REPO, stdio: 'inherit' });
  if (status !== 0) failed.push(`${name} (exit ${status})`);
}

console.log(failed.length
  ? `\ncheck:design failed: ${failed.join(', ')}`
  : `\ncheck:design passed: ${STEPS.length} checks`);
process.exit(failed.length ? 1 : 0);
