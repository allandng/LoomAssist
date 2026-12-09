import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { parseKey, runPlans } from '../scripts/lib/driver.mjs';
import { fixturePlanPath, startFixtureServer } from './fixture-server.mjs';

let server, base, report, outDir;
const byId = (id) => report.cases.find((c) => c.id === id);
const check = (caseId, label) => {
  const k = byId(caseId).checks.find((x) => x.label === label);
  assert.ok(k, `no check labelled "${label}" in ${caseId}`);
  return k;
};

async function runCases(cases) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-cases-test-'));
  try {
    const r = await runPlans([{ file: 'cases', plan: { settle: 100, expectTimeout: 800, cases } }], { outDir: dir, base, log: () => {} });
    return Object.fromEntries(r.cases.map((c) => [c.name, c]));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const checkOf = (c, label) => {
  const k = c.checks.find((x) => x.label === label);
  assert.ok(k, `no check labelled "${label}" in ${c.id}${c.error ? ` (${c.error})` : ''}`);
  return k;
};

before(async () => {
  ({ server, base } = await startFixtureServer());
  outDir = mkdtempSync(path.join(os.tmpdir(), 'verify-driver-test-'));
  const plan = JSON.parse(readFileSync(fixturePlanPath, 'utf8'));
  report = await runPlans([{ file: fixturePlanPath, plan }], { outDir, base, log: () => {} });
}, { timeout: 300000 });

after(() => {
  server?.close();
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

describe('actions', () => {
  it('every step type acts like a user and the page sees it', () => {
    const c = byId('actions@dark@1280x820');
    assert.equal(c.error, undefined);
    const failed = c.checks.filter((k) => k.status !== 'pass');
    assert.deepEqual(failed, []);
    assert.equal(c.status, 'pass');
    assert.ok(c.screenshots.some((s) => s.includes('--mid')), 'mid-case screenshot');
  });
  it('a failed route reaches the page and is not reported as a failed request', () => {
    const c = byId('route-fail@dark@1280x820');
    assert.equal(check(c.id, 'a failed route reaches the page').status, 'pass');
    assert.equal(c.checks.find((k) => k.kind === 'network').status, 'pass');
  });
  it('goto with after leaves a held request loading, and pages run in en-US', () => {
    const c = byId('loading-state@dark@1280x820');
    assert.equal(c.status, 'pass', JSON.stringify(c.checks.filter((k) => k.status !== 'pass')));
    assert.equal(check(c.id, 'a held request is still loading after goto').status, 'pass');
    assert.equal(check(c.id, 'pages run in en-US').status, 'pass');
  });
  it('an action whose target never appears stops the case with an error', () => {
    const c = byId('action-error@dark@1280x820');
    assert.equal(c.status, 'error');
    assert.match(c.error, /step \d+ click: no visible element for role=button name="Not here"/);
    assert.equal(c.checks.find((k) => k.label === 'never reached'), undefined);
    assert.deepEqual(c.uncheckedIds, ['P1-9']);
  });
  it('a failed check with stop ends the case and names the ids it skipped', () => {
    const c = byId('stop-early@dark@1280x820');
    assert.equal(c.status, 'fail');
    assert.equal(c.checks.find((k) => k.label === 'skipped after stop'), undefined);
    assert.deepEqual(c.uncheckedIds, ['P1-8']);
  });
});

describe('assertions that hold', () => {
  it('pass', () => {
    const c = byId('assertions-pass@dark@1280x820');
    assert.deepEqual(c.checks.filter((k) => k.status !== 'pass'), []);
  });
  it('measure contrast against WCAG reference values', () => {
    const ratio = (label) => check('assertions-pass@dark@1280x820', label).measured[0].ratio;
    assert.equal(ratio('contrast black on white'), 21);
    assert.ok(Math.abs(ratio('contrast 767676 on white') - 4.54) < 0.02);
    assert.ok(Math.abs(ratio('contrast oklch') - 21) < 0.01);
    const big = check('assertions-pass@dark@1280x820', 'contrast large text').measured[0];
    assert.equal(big.large, true);
    assert.ok(big.ratio >= 3 && big.ratio < 3.1);
    assert.ok(Math.abs(ratio('contrast over a translucent layer') - 5.3) < 0.1, 'black on 50% black over white is about 5.3:1');
  });
});

describe('assertions that must fail', () => {
  const id = 'assertions-fail@dark@1280x820';
  it('every one fails and the case fails', () => {
    const c = byId(id);
    const labelled = c.checks.filter((k) => k.label?.startsWith('F '));
    assert.equal(labelled.length, 13);
    assert.deepEqual(labelled.filter((k) => k.status !== 'fail').map((k) => k.label), []);
    assert.equal(c.status, 'fail');
  });
  it('say why', () => {
    assert.match(check(id, 'F contrast').detail, /^4\.48:1 \(#777777 on #ffffff\), want 4\.5:1/);
    assert.match(check(id, 'F covered').detail, /covered by div#overlay/);
    assert.match(check(id, 'F clipped').detail, /clipped by div#clipbox .*\(right \d+px\)/);
    assert.match(check(id, 'F below the fold').detail, /outside the viewport/);
    assert.match(check(id, 'F visible').detail, /^0 visible/);
    assert.match(check(id, 'F style').detail, /color is rgb\(0, 0, 0\), want rgb\(255, 0, 0\)/);
  });
  it('report console errors and failed requests', () => {
    const c = byId(id);
    assert.match(c.checks.find((k) => k.kind === 'console').detail, /boom from fixture/);
    const net = c.checks.find((k) => k.kind === 'network');
    assert.equal(net.status, 'fail');
    assert.match(net.detail, /GET http:\/\/127\.0\.0\.1:\d+\/missing -> 404/);
  });
  it('pass once the same errors are allowlisted', () => {
    assert.equal(byId('allowlist@dark@1280x820').status, 'pass');
  });
});

describe('variants', () => {
  it('expand a case per theme and size, seed storage once, and filter steps with only', () => {
    for (const id of ['themes@dark@1280x820', 'themes@light@960x640']) {
      const c = byId(id);
      assert.equal(c.status, 'pass', `${id}: ${JSON.stringify(c.checks.filter((k) => k.status !== 'pass'))}`);
    }
    assert.equal(byId('themes@dark@1280x820').checks.some((k) => k.label === 'light seeded'), false);
    assert.equal(byId('themes@light@960x640').checks.some((k) => k.label === 'viewport 960x640'), true);
  });
});

describe('evidence', () => {
  it('writes report.json, summary.txt and a screenshot per case', () => {
    const saved = JSON.parse(readFileSync(path.join(outDir, 'report.json'), 'utf8'));
    assert.equal(saved.cases.length, 10);
    assert.equal(saved.result, 'FAIL');
    for (const c of saved.cases) assert.ok(existsSync(path.join(outDir, c.screenshots.at(-1))), `screenshot for ${c.id}`);
    const summary = readFileSync(path.join(outDir, 'summary.txt'), 'utf8');
    assert.match(summary, /failing ids: P0-1 P0-2\nunchecked ids \(their case stopped early\): P1-8 P1-9\nRESULT: FAIL {2}cases 7\/10 passed \(2 failed, 1 errors\)/);
  });
});

describe('clock date', () => {
  it('moves the page clock to another day and keeps it running', { timeout: 120000 }, async () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-clock-test-'));
    try {
      const plan = { cases: [{ name: 'clock', path: '/page2.html', steps: [
        { expect: 'js', expr: "(() => { const d = new Date(); return d.getFullYear() === 2031 && d.getMonth() === 1 && d.getDate() === 3; })()", label: 'new Date() is on the clock date' },
        { expect: 'js', expr: "new Date(Date.now()).toDateString() === 'Mon Feb 03 2031' && new Date(2020, 0, 1).getFullYear() === 2020", label: 'Date.now and explicit dates' },
        { expect: 'js', expr: "new Date() instanceof Date && typeof Date() === 'string'", label: 'instanceof and Date() still work' },
        { expect: 'js', expr: "(async () => { const a = Date.now(); await new Promise((r) => setTimeout(r, 120)); return Date.now() - a >= 100; })()", label: 'the clock runs' },
      ] }] };
      const r = await runPlans([{ file: 'clock', plan }], { outDir: dir, base: report.base, clockDate: '2031-02-03', log: () => {} });
      assert.deepEqual(r.cases[0].checks.filter((k) => k.status !== 'pass'), []);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('run storage', () => {
  const plan = { settle: 100, expectTimeout: 800, themeKey: 'fixture-theme', storage: { loom_font_dyslexic: 'plan' }, cases: [
    { name: 'case-storage', path: '/page2.html', storage: { loom_font_dyslexic: 'case' }, steps: [
      { expect: 'js', expr: "String(localStorage.getItem('loom_font_dyslexic'))", label: 'report only: the font key' },
      { expect: 'js', expr: "String(localStorage.getItem('fixture-theme'))", label: 'report only: the theme key' },
    ] },
    { name: 'plan-storage', path: '/page2.html', steps: [
      { expect: 'js', expr: "String(localStorage.getItem('loom_font_dyslexic'))", label: 'report only: the font key' },
    ] },
  ] };
  const runWith = async (storage) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'verify-storage-test-'));
    try {
      const r = await runPlans([{ file: 'storage', plan }], { outDir: dir, base, storage, log: () => {} });
      return { r, cases: Object.fromEntries(r.cases.map((c) => [c.name, c])), summary: readFileSync(path.join(dir, 'summary.txt'), 'utf8') };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const font = (c) => checkOf(c, 'report only: the font key').measured;
  let withIt, without;
  before(async () => {
    withIt = await runWith({ loom_font_dyslexic: 'true' });
    without = await runWith(undefined);
  }, { timeout: 120000 });

  it('reaches every case and wins over plan and case storage', () => {
    assert.equal(font(withIt.cases['case-storage']), 'true');
    assert.equal(font(withIt.cases['plan-storage']), 'true');
    assert.equal(checkOf(withIt.cases['case-storage'], 'report only: the theme key').measured, 'dark', 'the theme key is untouched');
  });
  it('leaves plan and case storage alone in a run without it', () => {
    assert.equal(font(without.cases['case-storage']), 'case');
    assert.equal(font(without.cases['plan-storage']), 'plan');
  });
  it('is recorded in report.json and summary.txt', () => {
    assert.deepEqual(withIt.r.storage, { loom_font_dyslexic: 'true' });
    assert.match(withIt.summary, /^extra storage: loom_font_dyslexic=true$/m);
    assert.deepEqual(without.r.storage, {});
    assert.match(without.summary, /^extra storage: none$/m);
  });
});

describe('typing', () => {
  const PRINTABLE_ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
  const TEXT = `${PRINTABLE_ASCII} café 😀`;
  let cases;
  before(async () => {
    cases = await runCases([
      { name: 'every-character', path: '/keys.html', steps: [
        { type: TEXT, into: { role: 'textbox', name: 'Field' } },
        { expect: 'js', expr: "document.getElementById('field').value", label: 'report only: what the field holds' },
        { expect: 'js', expr: 'JSON.stringify(window.keydowns)', label: 'report only: the keys the page saw' },
      ] },
      { name: 'letter-shortcut', path: '/keys.html', steps: [
        { type: 'n' },
        { expect: 'text', target: { css: '#shortcut-out' }, equals: 'n shortcut', label: 'a letter typed with no field focused reaches the page' },
      ] },
    ]);
  }, { timeout: 120000 });

  it('puts every printable character, an accented letter and an emoji into the focused field', () => {
    assert.equal(checkOf(cases['every-character'], 'report only: what the field holds').measured, TEXT);
  });
  it('sends each ASCII character as the key a US keyboard has for it, with Shift where the keyboard needs it', () => {
    const seen = JSON.parse(checkOf(cases['every-character'], 'report only: the keys the page saw').measured);
    const first = (key) => seen.find((k) => k.key === key);
    assert.deepEqual(first('a'), { key: 'a', code: 'KeyA', keyCode: 65, shift: false });
    assert.deepEqual(first('A'), { key: 'A', code: 'KeyA', keyCode: 65, shift: true });
    assert.deepEqual(first('('), { key: '(', code: 'Digit9', keyCode: 57, shift: true });
    assert.deepEqual(first('.'), { key: '.', code: 'Period', keyCode: 190, shift: false });
    assert.deepEqual(first('"'), { key: '"', code: 'Quote', keyCode: 222, shift: true });
    const navigation = new Set([33, 34, 35, 36, 37, 38, 39, 40, 45, 46]);
    assert.deepEqual(seen.filter((k) => navigation.has(k.keyCode)), [], 'no character arrives as an arrow, Home, End, Page, Insert or Delete key');
  });
  it('a letter typed with no field focused still reaches the page, so single-key shortcuts fire', () => {
    assert.equal(checkOf(cases['letter-shortcut'], 'a letter typed with no field focused reaches the page').status, 'pass');
  });
});

describe('clicking a control that something covers', () => {
  const addItem = { role: 'button', name: 'Add item' };
  let cases;
  before(async () => {
    cases = await runCases([
      { name: 'under-the-footer', path: '/sheet.html', steps: [
        { click: addItem },
        { expect: 'text', target: { css: '#out' }, equals: 'added', label: 'Add item took the click, and Save did not' },
      ] },
      { name: 'under-a-scrim', path: '/sheet.html?scrim', steps: [{ click: addItem }] },
      { name: 'in-a-box-the-user-cannot-scroll', path: '/sheet.html?locked', steps: [{ click: addItem }] },
    ]);
  }, { timeout: 120000 });

  it('scrolls the sheet body the way a user would, then clicks the control', () => {
    const c = cases['under-the-footer'];
    assert.equal(c.error, undefined);
    assert.equal(checkOf(c, 'Add item took the click, and Save did not').status, 'pass');
  });
  it('still fails under a modal scrim, with the message it gave before scrolling', () => {
    const c = cases['under-a-scrim'];
    assert.equal(c.status, 'error');
    assert.match(c.error, /^step 1 click: cannot click role=button name="Add item": covered by div#scrim$/);
  });
  it('does not scroll a box the user cannot scroll, so the footer still covers the control', () => {
    const c = cases['in-a-box-the-user-cannot-scroll'];
    assert.equal(c.status, 'error');
    assert.match(c.error, /^step 1 click: cannot click role=button name="Add item": covered by button#save "Save"$/);
  });
});

describe('parseKey', () => {
  it('maps combos to the key, code and modifiers Chrome expects', () => {
    assert.deepEqual(parseKey('Ctrl+K'), { key: 'k', code: 'KeyK', vk: 75, text: undefined, modifiers: 2 });
    assert.deepEqual(parseKey('Shift+?'), { key: '?', code: 'Slash', vk: 191, text: '?', modifiers: 8 });
    assert.deepEqual(parseKey('('), { key: '(', code: 'Digit9', vk: 57, text: '(', modifiers: 0 });
    assert.deepEqual(parseKey('Enter'), { key: 'Enter', code: 'Enter', vk: 13, text: '\r', modifiers: 0 });
    assert.throws(() => parseKey('Hyper+x'), /unknown modifier/);
  });
});
