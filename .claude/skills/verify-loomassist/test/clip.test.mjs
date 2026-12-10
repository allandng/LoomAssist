import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { runPlans } from '../scripts/lib/driver.mjs';
import { fillVars, weekVars } from '../scripts/verify.mjs';

const planDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plans');
const screens = fillVars(JSON.parse(readFileSync(path.join(planDir, 'screens.json'), 'utf8')), weekVars('2026-12-09'));
const planStep = (caseName, label) => {
  const s = screens.cases.find((c) => c.name === caseName)?.steps.find((x) => x.label === label);
  assert.ok(s, `no step labelled "${label}" in screens/${caseName}`);
  return s;
};

const scenarios = [];
const scenario = (name, { css = '', body, step, fails = false, detail }) => scenarios.push({
  name, step, fails, detail,
  html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>body { margin: 0; font: 14px/1.4 sans-serif } ${css}</style></head><body>${body}</body></html>`,
});

// A week-grid event the way CalendarPage draws it: FullCalendar's event frame clips, and the pill is
// a grid of title over time and chips that hides its own overflow.
const PILL_CSS = `.fc-timegrid-event { display: block; width: 140px; margin: 8px }
  .fc-event-main { overflow: hidden; height: 100% }
  ._pill_ab12c { display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: 'title title' 'time chips'; align-items: start; column-gap: 4px; height: 100%; box-sizing: border-box;
    padding: 2px 6px; overflow: hidden; font: 13px/1.2 sans-serif }
  ._pillTitle_ab12c { grid-area: title; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden }
  ._pillTime_ab12c { grid-area: time; font-size: 11px }
  ._pillChips_ab12c { grid-area: chips; height: 13px; overflow: hidden; font-size: 11px; text-align: right }
  ._pillChips_ab12c > span { display: inline-block; white-space: nowrap }`;
const pill = (height, chips = '') => `<a class="fc-event fc-timegrid-event" style="height:${height}px" role="button" aria-label="Design Review Meeting, 9:00 AM">
  <div class="fc-event-main"><div class="_pill_ab12c"><span class="_pillTime_ab12c">9:00 AM</span>
  <span class="_pillTitle_ab12c">Design Review Meeting</span><span class="_pillChips_ab12c">${chips}</span></div></div></a>`;
const weekPills = planStep('calendar-week', 'no week pill cuts its title or time row');
scenario('pill-time-row-cut', { css: PILL_CSS, body: pill(30), step: weekPills, fails: true,
  detail: /^1 of 1 cut: "9:00 AM Design Review Meeting" cut \d+(\.\d)?px at the bottom by its own box/ });
scenario('pill-fits', { css: PILL_CSS, body: pill(60), step: weekPills });
scenario('pill-chip-hidden-on-purpose', { css: PILL_CSS, body: pill(60, '<span>→ 15m</span><span>2/3 done, a long chip</span>'), step: weekPills });

const ELLIPSIS_CSS = `.title { width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }`;
const longTitle = '<div class="title">Numerical Methods and Scientific Computing</div>';
const titleStep = (allowEllipsis) => ({ expect: 'notClipped', target: { css: '.title' }, ...(allowEllipsis ? { allowEllipsis } : {}), label: 'the title is not cut' });
scenario('ellipsis-without-the-option', { css: ELLIPSIS_CSS, body: longTitle, step: titleStep(false), fails: true,
  detail: /"Numerical Methods and Scientific Computing" cut \d+(\.\d)?px at the right by its own box \(ends in an ellipsis; allowEllipsis is off\)$/ });
scenario('ellipsis-with-the-option', { css: ELLIPSIS_CSS, body: longTitle, step: titleStep(true), detail: /^1 checked, none cut, 1 end in an allowed ellipsis$/ });
scenario('ellipsis-option-still-catches-a-vertical-cut', { css: `${ELLIPSIS_CSS} .title { height: 8px }`, body: longTitle, step: titleStep(true), fails: true,
  detail: /at the bottom by its own box/ });
scenario('wrapped-text-cut-without-ellipsis', { css: '.title { width: 120px; height: 20px; overflow: hidden }', body: longTitle, step: titleStep(true), fails: true });

// The event sheet's date and time fields. Chrome draws their value in a shadow tree that leaves
// scrollWidth equal to clientWidth, so these prove the check reads the drawn fields.
const SHEET_CSS = `.input { box-sizing: border-box; width: 100%; height: 32px; padding: 0 10px; font: 14px sans-serif } .w { margin: 4px }`;
const sheet = (dateW, timeW) => `<div role="dialog" aria-modal="true" aria-label="Edit event"><h2>Edit event</h2>
  <div class="w" style="width:${dateW}px"><input class="input" type="date" value="2026-12-09" aria-label="Date"></div>
  <div class="w" style="width:${timeW}px"><input class="input" type="time" step="300" value="10:30" aria-label="Start time"></div>
  <div class="w" style="width:${timeW}px"><input class="input" type="time" step="300" value="11:00" aria-label="End time"></div></div>`;
const sheetFields = planStep('sheet-event-existing', 'the date and time fields show their whole value');
scenario('time-field-narrower-than-its-value', { css: SHEET_CSS, body: sheet(160, 90), step: sheetFields, fails: true,
  detail: /^2 of 3 cut: Start time "10:30" cut \d+(\.\d)?px at the right by its own box; End time "11:00" cut/ });
scenario('date-field-narrower-than-its-value', { css: SHEET_CSS, body: sheet(100, 150), step: sheetFields, fails: true, detail: /^1 of 3 cut: Date "2026-12-09" cut/ });
scenario('date-and-time-fields-fit', { css: SHEET_CSS, body: sheet(160, 150), step: sheetFields, detail: /^3 checked, none cut$/ });
scenario('text-field-narrower-than-its-value', { css: SHEET_CSS, body: '<div class="w" style="width:60px"><input class="input" value="Design Review Meeting" aria-label="Title"></div>',
  step: { expect: 'notClipped', target: { css: 'input' }, label: 'the field shows its value' }, fails: true, detail: /Title "Design Review Meeting" cut \d+(\.\d)?px at the right/ });

// The walk up: an ancestor that hides overflow cuts a child that shows its own, a box the user can
// scroll ends the walk, and so does the boundary.
const NEST_CSS = `.clip { width: 100px; overflow: hidden } .scroll { width: 100px; overflow: auto } .label { white-space: nowrap }
  .left { margin-left: -30px }`;
const label = (boundary) => ({ expect: 'notClipped', target: { css: '.label' }, ...(boundary ? { boundary } : {}), label: 'the label is not cut' });
scenario('cut-by-an-ancestor', { css: NEST_CSS, body: '<div class="clip"><div><span class="label">Tuesday, December 8, 2026</span></div></div>', step: label(), fails: true,
  detail: /"Tuesday, December 8, 2026" cut \d+(\.\d)?px at the right by div\.clip/ });
scenario('cut-on-the-left', { css: NEST_CSS, body: '<div class="clip"><div class="label left">9:00 AM</div></div>', step: label(), fails: true, detail: /cut 30px at the left by div\.clip/ });
scenario('a-scroll-box-ends-the-walk', { css: NEST_CSS, body: '<div class="clip"><div class="scroll"><span class="label">Tuesday, December 8, 2026</span></div></div>', step: label() });
scenario('the-boundary-ends-the-walk', { css: NEST_CSS, body: '<div class="clip"><div class="cell"><span class="label">Tuesday, December 8, 2026</span></div></div>', step: label('.cell') });
scenario('a-boundary-that-matches-nothing', { css: NEST_CSS, body: '<div class="clip"><span class="label">9:00 AM</span></div>', step: label('.fc-nothing'), fails: true,
  detail: /^no element at or above span\.label matches boundary "\.fc-nothing"$/ });

let server, outDir, report;
before(async () => {
  const pages = new Map(scenarios.map((s) => [`/${s.name}`, s.html]));
  server = http.createServer((req, res) => {
    const html = pages.get(new URL(req.url, 'http://x').pathname);
    if (!html) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  outDir = mkdtempSync(path.join(os.tmpdir(), 'verify-clip-test-'));
  const plan = { settle: 50, expectTimeout: 300, cases: scenarios.map((s) => ({ name: s.name, path: `/${s.name}`, steps: [s.step] })) };
  report = await runPlans([{ file: 'clip', plan }], { outDir, base: `http://127.0.0.1:${server.address().port}`, log: () => {} });
}, { timeout: 300000 });

after(() => {
  server?.close();
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

describe('notClipped', () => {
  for (const s of scenarios) {
    it(`${s.name}: ${s.fails ? 'fails' : 'passes'}`, () => {
      const c = report.cases.find((x) => x.name === s.name);
      assert.equal(c.error, undefined, c.error);
      const k = c.checks.find((x) => x.label === s.step.label);
      assert.ok(k, `no check "${s.step.label}" ran`);
      assert.equal(k.status, s.fails ? 'fail' : 'pass', k.detail);
      if (s.detail) assert.match(k.detail, s.detail);
    });
  }
});
