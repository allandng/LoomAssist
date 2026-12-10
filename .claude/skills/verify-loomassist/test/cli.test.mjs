import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { lintFeatures, lintPlan } from '../scripts/lib/lint.mjs';
import { defaultSeedDay, fillVars, weekVars } from '../scripts/verify.mjs';

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'verify.mjs');
const home = path.join(os.tmpdir(), `verify-cli-home-${process.pid}`);
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, TEMP: os.tmpdir(), LOOM_VERIFY_DIR: home } });

describe('seeded week variables', () => {
  it('name the Monday to Sunday that holds the seed day', () => {
    assert.deepEqual(weekVars('2026-12-09'), {
      TODAY: '2026-12-09', MON: '2026-12-07', TUE: '2026-12-08', WED: '2026-12-09', THU: '2026-12-10', FRI: '2026-12-11', SAT: '2026-12-12', SUN: '2026-12-13',
    });
    assert.equal(weekVars('2026-12-13').MON, '2026-12-07', 'Sunday belongs to the week before it');
    assert.equal(weekVars('2026-12-07').SUN, '2026-12-13');
    assert.equal(weekVars('2027-01-01').MON, '2026-12-28', 'across a year end');
  });
  it('fill plan strings and refuse unknown names', () => {
    const vars = weekVars('2026-12-09');
    assert.deepEqual(fillVars({ steps: [{ expect: 'visible', target: { css: 'td[data-date="{{TUE}}"]' } }] }, vars),
      { steps: [{ expect: 'visible', target: { css: 'td[data-date="2026-12-08"]' } }] });
    assert.throws(() => fillVars('{{NEXT_WEEK}}', vars), /unknown plan variable \{\{NEXT_WEEK\}\}/);
  });
  it('default the seed day to today, or Saturday when today is a Sunday', () => {
    assert.equal(defaultSeedDay(new Date(2026, 11, 9, 15)), '2026-12-09');
    assert.equal(defaultSeedDay(new Date(2026, 11, 13, 15)), '2026-12-12', 'a Sunday falls back to the Saturday of the seeded week');
    assert.equal(defaultSeedDay(new Date(2026, 10, 1, 0, 5)), '2026-10-31', 'across a month start');
  });
});

describe('lint', () => {
  it('accepts a well-formed plan and collects its ids', () => {
    const r = lintPlan('ok', { cases: [{ name: 'home', path: '/home', steps: [
      { click: { role: 'button', name: '/^New event/' } },
      { expect: 'contrast', target: { role: 'button', name: '/^New event/' }, ids: ['HO5'], label: 'label readable' },
    ] }] });
    assert.deepEqual(r.problems, []);
    assert.deepEqual([...r.ids.keys()], ['HO5']);
  });
  it('names each mistake', () => {
    const r = lintPlan('bad', { cases: [
      { name: 'Bad Name', steps: [
        { clik: { role: 'button' } },
        { expect: 'visibel', target: { role: 'button' }, label: 'x' },
        { expect: 'visible', target: { role: 'button', nmae: 'x' }, label: 'y' },
        { expect: 'contrast', target: { css: 'p' }, ids: ['P0-1'], label: 'z' },
        { expect: 'visible', target: { css: 'p' } },
        { press: 'Hyper+x' },
        { goto: '/calendar?d={{NEXTWEEK}}' },
      ] },
      { name: 'dup', variants: 'nope', steps: [] },
      { name: 'dup', steps: [] },
    ] });
    const text = r.problems.join('\n');
    for (const want of [/case name must be lowercase/, /needs exactly one action/, /unknown key "clik"/, /unknown expect "visibel"/, /unknown locator key "nmae"/,
      /"P0-1" is not a punch-list id/, /expect needs a label/, /unknown modifier/, /unknown variable \{\{NEXTWEEK\}\}/, /unknown variant set "nope"/, /duplicate case name/]) {
      assert.match(text, want);
    }
  });
  it('keeps allowEllipsis and boundary on notClipped, as a boolean and a selector', () => {
    const plan = (...steps) => ({ cases: [{ name: 'pills', steps }] });
    const pills = { expect: 'notClipped', target: { css: "[class*='_pill_']" }, label: 'no pill is cut' };
    assert.deepEqual(lintPlan('ok', plan({ ...pills, allowEllipsis: true, boundary: '.fc-event' })).problems, []);
    assert.deepEqual(lintPlan('bad', plan(
      { expect: 'visible', target: { css: 'p' }, boundary: '.fc-event', label: 'a' },
      { ...pills, allowEllipsis: 'yes' },
      { ...pills, boundary: '' },
    )).problems, [
      'bad/pills step 0: "boundary" belongs to expect notClipped',
      'bad/pills step 1: allowEllipsis must be true or false',
      'bad/pills step 2: boundary must be a CSS selector',
    ]);
  });
  it('wants a screenshot of a dialog before Escape closes it', () => {
    const open = { expect: 'visible', target: { role: 'alertdialog', name: 'Discard changes?' }, label: 'asks first' };
    const plan = (...steps) => ({ cases: [{ name: 'sheet', steps: [{ press: 'n' }, open, ...steps] }] });
    assert.deepEqual(lintPlan('ok', plan({ screenshot: 'confirm' }, { press: 'Escape' }, { press: 'Escape' })).problems, []);
    assert.deepEqual(lintPlan('click', plan({ click: { role: 'button', name: 'Discard' } })).problems, [], 'a click that closes it is not judged');
    assert.deepEqual(lintPlan('bad', plan({ press: 'Tab' }, { press: 'Escape' })).problems,
      ['bad/sheet step 3: Escape closes the alertdialog shown at step 1 before a screenshot step photographs it']);
    const reopened = lintPlan('again', plan({ screenshot: 'confirm' }, { press: 'Escape' }, open, { press: 'Escape' }));
    assert.deepEqual(reopened.problems, ['again/sheet step 5: Escape closes the alertdialog shown at step 4 before a screenshot step photographs it']);
  });
  it('cross-checks the feature map against the plans', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-lint-test-'));
    try {
      const features = path.join(dir, 'features');
      mkdirSync(features);
      writeFileSync(path.join(features, 'README.md'), '# Map\n\nIndex.\n\n- [Home](./home.md)\n');
      writeFileSync(path.join(features, 'home.md'), '# Home\n\nThe landing page.\n\n## Sub-features\n\n- `HO5` label\n- `HO9` not checked\n\n## How to get to it (user POV)\n\n- x\n\n## Driving it with verify-loomassist\n\n- case `home-screen` and case `missing-case`\n\n## Gotchas\n\n- y\n');
      writeFileSync(path.join(features, 'tasks.md'), '# Tasks\n\nBoard.\n\n## Sub-features\n\n## Gotchas\n');
      const r = lintFeatures(features, new Map([['HO5', ['p/home-screen']], ['TA2', ['p/tasks-screen']]]), new Set(['home-screen']));
      const text = r.problems.join('\n');
      assert.match(text, /names case `missing-case`/);
      assert.match(text, /HO9 is listed in features\/home\.md but no plan check carries it/);
      assert.match(text, /TA2 is checked in p\/tasks-screen but no feature file lists it/);
      assert.match(text, /features\/tasks\.md: H2s must be exactly/);
      assert.match(text, /does not link \.\/tasks\.md/);
      assert.doesNotMatch(text, /HO5/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('read feature files with CRLF line ends the same as LF', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-lint-crlf-'));
    try {
      const features = path.join(dir, 'features');
      mkdirSync(features);
      const crlf = (s) => s.replace(/\n/g, '\r\n');
      writeFileSync(path.join(features, 'README.md'), crlf('# Map\n\nIndex.\n\n- [Home](./home.md)\n'));
      writeFileSync(path.join(features, 'home.md'), crlf('# Home\n\nThe landing page.\n\n## Sub-features\n\n- `HO5` label\n\n## How to get to it (user POV)\n\n- x\n\n## Driving it with verify-loomassist\n\n- case `home-screen`\n\n## Gotchas\n\n- y\n'));
      const r = lintFeatures(features, new Map([['HO5', ['p/home-screen']]]), new Set(['home-screen']));
      assert.deepEqual(r.problems, []);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('cli', () => {
  it('prints help and exits 0', () => {
    const r = run('--help');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /usage: node verify\.mjs <command>/);
  });
  it('rejects an unknown command or option with exit 2', () => {
    assert.equal(run('launch').status, 2);
    assert.equal(run('run', '--colour').status, 2);
  });
  it('refuses to run or stop a run that does not exist', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-cli-test-'));
    try {
      const r = run('run', '--run-dir', dir);
      assert.equal(r.status, 2);
      assert.match(r.stderr, /nothing is running\. Run "up" first/);
      const d = run('down', '--run-dir', dir);
      assert.equal(d.status, 0);
      assert.match(d.stdout, /DOWN: done/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('rejects a malformed --storage pair before looking for a running stack', () => {
    for (const bad of ['loom_font_dyslexic', '=true', 'a=1,,b=2']) {
      const r = run('run', '--storage', bad, '--run-dir', path.join(os.tmpdir(), 'verify-never-created'));
      assert.equal(r.status, 2, bad);
      assert.match(r.stderr, /--storage takes key=value pairs/, bad);
    }
  });
  it('refuses --storage that sets a plan theme key and points to --variants', () => {
    const r = run('all', '--storage', 'loom_font_dyslexic=true,loom-theme=light', '--run-dir', path.join(os.tmpdir(), 'verify-never-created'));
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--storage cannot set loom-theme.*--variants/);
  });
  it('rejects a malformed seed day before touching anything', () => {
    const r = run('up', '--seed-today', '2026-13-40', '--run-dir', path.join(os.tmpdir(), 'verify-never-created'));
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--seed-today must be YYYY-MM-DD/);
  });
});
