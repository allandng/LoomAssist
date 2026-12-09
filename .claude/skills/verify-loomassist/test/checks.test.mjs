// The repaired plan checks against pages that copy the app's markup. Each check must pass on the
// markup the app renders now and fail on the defect its punch-list id names. Steps are read from
// plans/*.json by label, so this runs the plan's own text, not a copy of it.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { runPlans } from '../scripts/lib/driver.mjs';
import { fillVars, weekVars } from '../scripts/verify.mjs';

const SEED = '2026-12-09';
const planDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plans');
const plans = Object.fromEntries(['screens', 'flows'].map((n) => [n, fillVars(JSON.parse(readFileSync(path.join(planDir, `${n}.json`), 'utf8')), weekVars(SEED))]));

// The steps of a plan case with these labels, in the order given. Calls the plan makes to the app's
// API go to /api8000 on the fixture server instead, where a scenario's routes answer them.
function fromPlan(plan, caseName, ...labels) {
  const c = plans[plan].cases.find((x) => x.name === caseName);
  assert.ok(c, `no case ${caseName} in ${plan}`);
  return labels.map((l) => {
    const s = c.steps.find((x) => x.label === l);
    assert.ok(s, `no step labelled "${l}" in ${plan}/${caseName}`);
    return JSON.parse(JSON.stringify(s).replaceAll('http://localhost:8000', '/api8000'));
  });
}

const pages = new Map();
const scenarios = [];
// A page at /<name> and a case that runs `steps` on it. `fails` lists the labels that must fail;
// without it every check must pass.
function scenario(name, { body, css = '', script = '', steps, fails, routes }) {
  pages.set(`/${name}`, `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${css}</style></head><body>${body}<script>${script}</script></body></html>`);
  scenarios.push({ name, path: `/${name}`, steps, fails, routes });
}

// ---- SH5: off a Mac the shortcut sheet has no Mac glyphs
const sheet = (keys) => `<div role="dialog" aria-modal="true" aria-labelledby="loom-shortcuts-title"><h2 id="loom-shortcuts-title">Keyboard shortcuts</h2>
  <ul><li><span>Undo / redo</span> ${keys.map((k) => `<kbd>${k}</kbd>`).join('')}</li><li><span>Close the top layer</span> <kbd>Esc</kbd></li></ul></div>`;
const sh5 = () => fromPlan('screens', 'shell-shortcut-sheet', 'off a Mac the sheet writes the mod key as Ctrl and shows no Mac glyphs');
if (process.platform !== 'darwin') {
  scenario('sh5-fixed', { body: sheet(['Ctrl', 'Z']), steps: sh5() });
  scenario('sh5-mac-glyphs', { body: sheet(['⌘', 'Z']), steps: sh5(), fails: sh5().map((s) => s.label) });
}

// ---- CA4: the year view counts every occurrence; month names are found whatever their case
const year = (n) => `<div class="month"><button type="button" style="text-transform:uppercase;background:none;border:0;color:#333"
    title="Open January 2026 in Month view">January</button>
  <button type="button" aria-label="Tuesday, December 8, 2026, ${n} events" title="Tuesday, December 8, 2026, ${n} events">8</button></div>`;
const ca4 = () => fromPlan('screens', 'calendar-year', 'the seeded Tuesday counts the standup occurrence (standup, 1:1, run)',
  'month names are readable (CSS upper-cases them, and Chrome names the button JANUARY)');
scenario('ca4-fixed', { body: year(3), steps: ca4() });
scenario('ca4-series-counted-once', { body: year(2), steps: ca4(), fails: [ca4()[0].label] });

// ---- CA9: agenda day headers are one "Mon, Dec 7" row; today's carries a Today badge
const cushion = (inner, style = '') => `<table><tr><th><div class="fc-list-day-cushion" style="${style}">${inner}</div></th></tr></table>`;
const ca9 = () => fromPlan('screens', 'calendar-agenda', 'each day header reads like Mon, Dec 7, with only a Today badge after it',
  "each day header's date and badge sit on one line");
scenario('ca9-fixed', {
  body: cushion('<span><span>Mon, Dec 7</span></span>') + cushion('<span><span>Wed, Dec 9</span><span class="badge" style="margin-left:6px">Today</span></span>'),
  steps: ca9(),
});
scenario('ca9-stacked', {
  body: cushion('<span style="display:block;text-transform:uppercase">Mon</span><span style="display:block">7</span>'),
  steps: ca9(), fails: ca9().map((s) => s.label),
});
scenario('ca9-wrapped', { body: cushion('<span>Mon, Dec 7</span>', 'width:40px'), steps: ca9(), fails: [ca9()[1].label] });

// ---- CA5: deleting one date of a series names the date and offers both scopes
const scopeAsk = (date, buttons) => `<div role="alertdialog" aria-modal="true" aria-labelledby="t" aria-describedby="d">
  <h2 id="t">Delete "Team Standup"?</h2><p id="d">"Team Standup" repeats. Delete only ${date}, or every date? You can undo from the toast.</p>
  ${buttons.map((b) => `<button type="button">${b}</button>`).join('')}</div>`;
const ca5 = () => fromPlan('screens', 'calendar-select', 'the delete confirm names the one date it would delete (the clicked Wednesday)',
  'the confirm offers this date only', 'and every date');
scenario('ca5-fixed', { body: scopeAsk('Wed, Dec 9', ['Cancel', 'All events', 'This event']), steps: ca5() });
scenario('ca5-series-start-date', { body: scopeAsk('Mon, Dec 7', ['Cancel', 'All events', 'This event']), steps: ca5(), fails: [ca5()[0].label] });
scenario('ca5-no-scope', {
  body: '<div role="alertdialog" aria-label="Delete event"><h2>Delete "Team Standup"?</h2><p>This cannot be undone.</p><button>Cancel</button><button>Delete</button></div>',
  steps: ca5(), fails: ca5().map((s) => s.label),
});

// ---- MO7: a template's Edit opens a form that renames it, and the rename is saved
const tplForm = (field) => `<div role="dialog" aria-label="Templates"><h2>Templates</h2><ul><li><form>
  <label for="n">${field}</label><input id="n" value="Gym Session"><button type="button">Cancel</button><button type="submit">Save template</button>
  </form></li></ul></div>`;
const mo7 = () => fromPlan('screens', 'modal-templates', "Edit opens a form whose Name field holds the template's name and can be changed");
scenario('mo7-fixed', { body: tplForm('Name'), steps: mo7() });
scenario('mo7-no-name-field', { body: tplForm('Event title'), steps: mo7(), fails: mo7().map((s) => s.label) });
const mo7api = () => fromPlan('flows', 'flow-template-rename', 'the API holds the new name and the rest of the template is unchanged');
const gym = { id: 3, name: 'Verify gym', title: 'Gym', description: 'Workout', duration_minutes: 60, is_recurring: false, recurrence_days: '', calendar_id: 2 };
scenario('mo7-api-renamed', { body: '<p>api</p>', steps: mo7api(), routes: [{ route: '/api8000/templates/$', json: [gym] }] });
scenario('mo7-api-not-saved', { body: '<p>api</p>', steps: mo7api(), routes: [{ route: '/api8000/templates/$', json: [{ ...gym, name: 'Gym Session' }] }], fails: mo7api().map((s) => s.label) });
scenario('mo7-api-title-lost', { body: '<p>api</p>', steps: mo7api(), routes: [{ route: '/api8000/templates/$', json: [{ ...gym, title: 'Verify gym' }] }], fails: mo7api().map((s) => s.label) });

// ---- modals-panel: the panel footer is one Import and share menu; time-block templates sit under New template
const panelMenus = {
  isBtn: [['Import an .ics file', 'Import a calendar file'], ['Scan a syllabus', 'Scan a syllabus'], ['Share availability', 'Send availability']],
  tplBtn: [['New time-block template', 'New time-block template'], ['Save this week as a template', 'Save week as template']],
};
scenario('panel-menus', {
  body: `<aside aria-label="Calendar panel"><button id="tplBtn" aria-label="New template" aria-haspopup="menu">+</button>
    <button id="isBtn" aria-haspopup="menu"><svg aria-hidden="true" width="12" height="12"></svg>Import and share</button></aside>
    <div id="menus"></div><div id="dialogs"></div>`,
  script: `const menus = ${JSON.stringify(panelMenus)};
    for (const id in menus) document.getElementById(id).onclick = () => {
      document.getElementById('menus').innerHTML = '<div role="menu">' + menus[id].map(([label, title]) =>
        '<button role="menuitem" data-title="' + title + '"><span aria-hidden="true">+</span><span>' + label + '</span></button>').join('') + '</div>';
    };
    document.getElementById('menus').onclick = (e) => {
      const b = e.target.closest('[role=menuitem]'); if (!b) return;
      document.getElementById('menus').innerHTML = '';
      document.getElementById('dialogs').innerHTML = '<div role="dialog" aria-labelledby="dt"><h2 id="dt">' + b.dataset.title + '</h2><button>Save template</button></div>';
    };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.getElementById('dialogs').innerHTML = ''; });`,
  steps: plans.screens.cases.find((c) => c.name === 'modals-panel').steps,
});

// ---- TA2: board columns keep a 240px floor, No timeline leads, overflow scrolls where it can be seen
// ---- TA3: the toolbar and panel counts meet 4.5:1
const BOARD_CSS = `body { margin: 0; display: flex; height: 100vh; overflow: hidden; font: 14px sans-serif; background: #111; color: #eee }
  aside { width: 280px; flex: none } .main { width: 1000px; overflow: hidden; display: flex; flex-direction: column }
  .scroll { flex: 1; overflow: auto; scrollbar-width: thin } .columns { display: flex; gap: 16px; min-width: min-content }
  .column { flex: 1 0 240px; min-width: 0 } .dim { color: #9a9aa6 }`;
const board = ({ css = '', groups = ['no-timeline', 'work', 'study', 'gym', 'home'], dim = '#9a9aa6' } = {}) => ({
  css: BOARD_CSS + css + `.dim { color: ${dim} }`,
  body: `<aside><span class="dim">3 open</span> <span class="dim">1 done</span></aside><div class="main">
    <div class="toolbar"><span class="dim">12 tasks</span></div><div class="scroll"><div class="columns">
    ${groups.map((g) => `<section class="column" aria-labelledby="tasks-group-${g}"><h3 id="tasks-group-${g}">${g}</h3><label><input type="checkbox"> a task</label></section>`).join('')}
    </div></div></div>`,
});
const ta2 = () => fromPlan('screens', 'tasks', 'columns keep a 240px floor, No timeline comes first when it has tasks, and overflow scrolls with a visible bar or a fade, never clipped');
const ta3 = () => fromPlan('screens', 'tasks', 'the toolbar count meets 4.5:1', 'the panel counts meet 4.5:1');
scenario('ta2-fixed-overflowing', { ...board(), steps: [...ta2(), ...ta3()] });
scenario('ta2-fits', { ...board({ css: '.main { width: 1400px }' }), steps: ta2() });
scenario('ta2-fade-instead-of-bar', { ...board({ css: '.scroll { scrollbar-width: none; mask-image: linear-gradient(to right, #000 90%, transparent) }' }), steps: ta2() });
scenario('ta2-clipped', { ...board({ css: '.scroll { overflow: hidden }' }), steps: ta2(), fails: [ta2()[0].label] });
scenario('ta2-off-screen', { ...board({ css: '.main, .scroll { overflow: visible }' }), steps: ta2(), fails: [ta2()[0].label] });
scenario('ta2-squeezed', { ...board({ css: '.column { flex: 1 1 0 }' }), steps: ta2(), fails: [ta2()[0].label] });
scenario('ta2-no-timeline-last', { ...board({ groups: ['work', 'study', 'gym', 'home', 'no-timeline'] }), steps: ta2(), fails: [ta2()[0].label] });
scenario('ta2-bar-hidden', { ...board({ css: '.scroll { scrollbar-width: none }' }), steps: ta2(), fails: [ta2()[0].label] });
scenario('ta2-webkit-bar-hidden', { ...board({ css: '.scroll { scrollbar-width: auto } .scroll::-webkit-scrollbar { display: none }' }), steps: ta2(), fails: [ta2()[0].label] });
scenario('ta3-dim-counts', { ...board({ dim: '#5c5c66' }), steps: ta3(), fails: ta3().map((s) => s.label) });

// ---- FO3: in both Focus layouts a card is not a button that holds buttons or links
const goodCard = `<div class="card"><label for="c1"><input id="c1" type="checkbox"><span></span></label>
  <button type="button" aria-pressed="false" aria-label="Read chapter 4. Focus on this task">Read chapter 4</button>
  <button type="button" aria-label="Pin Read chapter 4">pin</button><button type="button" aria-label="Options for Read chapter 4" aria-haspopup="menu">more</button></div>`;
const buttonCard = `<div class="card" role="button" tabindex="0"><input type="checkbox" aria-label="Done"><span>Read chapter 4</span>
  <button type="button" aria-label="Pin Read chapter 4">pin</button></div>`;
const linkInTitle = `<div class="card"><button type="button">Read chapter 4 <a href="#ev">Lecture</a></button></div>`;
const focusPage = ({ board = goodCard, list = goodCard } = {}) => ({
  body: `<div role="radiogroup" aria-label="Layout"><button role="radio" aria-checked="false" data-v="board"><span>Board</span></button>
    <button role="radio" aria-checked="true" data-v="list"><span>List</span></button></div><main id="m"></main>`,
  script: `const views = {
      board: ['backlog', 'doing', 'done'].map((s) => '<section aria-labelledby="focus-col-' + s + '"><h2 id="focus-col-' + s + '">' + s + '</h2><div draggable="true">' + ${JSON.stringify(board)} + '</div></section>').join(''),
      list: ['backlog', 'doing'].map((s) => '<section aria-labelledby="focus-list-' + s + '"><h2 id="focus-list-' + s + '">' + s + '</h2>' + ${JSON.stringify(list)} + '</section>').join(''),
    };
    const show = (v) => { document.getElementById('m').innerHTML = views[v]; document.querySelectorAll('[role=radio]').forEach((r) => r.setAttribute('aria-checked', String(r.dataset.v === v))); };
    document.querySelectorAll('[role=radio]').forEach((r) => { r.onclick = () => show(r.dataset.v); });
    show('list');`,
});
// The layout clicks carry no label, so the six FO3 steps are read by position from the Board click.
const FO3_STEPS = (() => {
  const c = plans.screens.cases.find((x) => x.name === 'focus-board');
  const at = c.steps.findIndex((x) => x.click?.name === 'Board');
  assert.ok(at >= 0, 'focus-board has no Board click');
  return c.steps.slice(at, at + 6);
})();
const fo3Labels = () => FO3_STEPS.filter((x) => x.ids?.includes('FO3')).map((x) => x.label);
const fo3 = (opts, fails) => ({ ...focusPage(opts), steps: FO3_STEPS, fails });
scenario('fo3-fixed', fo3({}));
scenario('fo3-board-card-is-button', fo3({ board: buttonCard }, [fo3Labels()[0]]));
scenario('fo3-list-row-is-button', fo3({ list: buttonCard }, [fo3Labels()[1]]));
scenario('fo3-link-inside-title', fo3({ board: linkInTitle, list: linkInTitle }, fo3Labels()));

// ---- CO2: past-due work reads "Past due · <date>", never a growing day count
const co2 = () => fromPlan('screens', 'courses-past-due', 'no badge counts days overdue forever',
  'past-due unscored work reads Past due and its due date, like Past due · Jan 6, 2020', 'scored work reads Graded');
const assignments = (badge) => `<ul><li>Verify past due <span class="badge"><svg aria-hidden="true" width="10" height="10"></svg>${badge}</span></li>
  <li>Verify graded <span class="badge">Graded</span></li></ul>`;
scenario('co2-fixed', { body: assignments('Past due · Jan 6, 2020'), steps: co2() });
scenario('co2-this-year', { body: assignments('Past due · Jan 6'), steps: co2() });
scenario('co2-days-overdue', { body: assignments('2529 days overdue'), steps: co2(), fails: co2().slice(0, 2).map((s) => s.label) });
scenario('co2-past-due-day-count', { body: assignments('Past due · 2529 days'), steps: co2(), fails: [co2()[1].label] });

// ---- CA1: a drag of one standup date asks, and each answer leaves the API as it should
const ca1Ask = () => fromPlan('flows', 'flow-recurring-drag', 'dragging one date of the repeating standup asks which dates to move',
  'the question offers this date only', 'and every date');
scenario('ca1-asks', { body: scopeAsk('Wed, Dec 9', ['Cancel', 'All events', 'This event']).replace('Delete', 'Move').replace('Delete', 'Move'), steps: ca1Ask() });
scenario('ca1-asks-no-scope', {
  body: '<div role="alertdialog" aria-labelledby="t"><h2 id="t">Move "Team Standup"?</h2><button>Cancel</button><button>Move</button></div>',
  steps: ca1Ask(), fails: ca1Ask().slice(1).map((s) => s.label),
});
const row = (o) => ({ id: 1, title: 'Team Standup', calendar_id: 1, is_recurring: true, recurrence_days: '1,2,3,4,5', skipped_dates: null, ...o });
const series = (start, o = {}) => row({ start_time: `${start}:00`, end_time: `${start.slice(0, 11)}${String(Number(start.slice(11, 13))).padStart(2, '0')}:30:00`, ...o });
const copy = (start, o = {}) => series(start, { id: 2, is_recurring: false, recurrence_days: null, ...o });
const other = { id: 9, title: 'Gym', calendar_id: 2, is_recurring: false, start_time: '2026-12-09T18:00:00', end_time: '2026-12-09T19:00:00' };
const ca1Api = (label, events, fails) => scenario(`ca1-api-${scenarios.length}`, {
  body: '<p>api</p>', steps: fromPlan('flows', 'flow-recurring-drag', label),
  routes: [{ route: '/api8000/events/\\?limit=1000$', json: [other, ...events] }], fails: fails ? [label] : undefined,
});
const afterCancel = 'after Cancel the API holds the series unchanged: first date Monday at 9:00, no skipped Wednesday, no copy';
const afterAll = 'All events moves the series to the 10 AM hour and keeps its first date, Monday, its days and its 30 minutes';
const afterOne = 'This event skips Wednesday in the series, leaves the series time alone, and adds one 30-minute copy on Wednesday in the 11 AM hour';
ca1Api(afterCancel, [series('2026-12-07T09:00')]);
ca1Api(afterCancel, [series('2026-12-09T10:00')], true); // the series was rewritten to start at the dragged date
ca1Api(afterCancel, [series('2026-12-07T09:00', { skipped_dates: '2026-12-09' })], true);
ca1Api(afterAll, [series('2026-12-07T10:00')]);
ca1Api(afterAll, [series('2026-12-09T10:00')], true); // Monday and Tuesday dropped
ca1Api(afterAll, [series('2026-12-07T09:00')], true);
ca1Api(afterAll, [series('2026-12-07T10:00', { recurrence_days: '3' })], true);
ca1Api(afterOne, [series('2026-12-07T10:00', { skipped_dates: '2026-12-09' }), copy('2026-12-09T11:00')]);
ca1Api(afterOne, [series('2026-12-07T10:00'), copy('2026-12-09T11:00')], true); // Wednesday drawn twice
ca1Api(afterOne, [series('2026-12-07T11:00', { skipped_dates: '2026-12-09' }), copy('2026-12-09T11:00')], true);
ca1Api(afterOne, [series('2026-12-07T10:00', { skipped_dates: '2026-12-09' })], true);
ca1Api(afterOne, [series('2026-12-07T10:00', { skipped_dates: '2026-12-09' }), copy('2026-12-09T11:00', { calendar_id: 2 })], true);

// ---- The calendar dock's warnings: closed with their buttons before the grid is used, and a
// report-only check that says whether they covered the grid's centre.
const REPORT_LABEL = 'report only, never fails: whether warnings cover the grid centre on first load (read the detail)';
const DISMISS_LABEL = 'close the warnings in the calendar dock with their close buttons, as a user would, before using the grid';
const [reportStep, dismissStep] = fromPlan('screens', 'calendar-quick-create', REPORT_LABEL, DISMISS_LABEL);
for (const [file, name] of [['screens', 'calendar-select'], ['screens', 'calendar-peek'], ['screens', 'calendar-quick-create'], ['screens', 'calendar-no-timelines'],
  ['screens', 'sheet-event-existing'], ['screens', 'sheet-event-delete-fails'], ['flows', 'flow-create-edit-delete-event'], ['flows', 'flow-drag-event'],
  ['flows', 'flow-undo-redo'], ['flows', 'flow-recurring-drag']]) {
  const steps = plans[file].cases.find((x) => x.name === name).steps;
  const at = steps.findIndex((x) => x.label === DISMISS_LABEL);
  const firstGrid = steps.findIndex((x) => ['click', 'dblclick', 'drag'].some((k) => k in x) && x.label !== DISMISS_LABEL);
  assert.ok(at >= 0 && at < firstGrid, `${file}/${name} closes the dock warnings before its first click or drag`);
}
const toast = (title, message, button) => `<div role="status" class="toast"><div>${title}</div><div>${message}</div>
  <button type="button" aria-label="${button}" onclick="this.closest('.toast').remove()">x</button></div>`;
const DOCK_CSS = `body { margin: 0 } .fc-view-harness { position: absolute; inset: 0; background: #222 }
  .dock { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); display: grid; gap: 8px } .toast { width: 420px; padding: 12px; background: #fff }`;
scenario('dock-warnings', {
  css: DOCK_CSS,
  body: `<div class="fc-view-harness"></div><div class="dock">
    ${toast('Numerical Methods', 'Problem Set 5 due today — no study time blocked.', 'Dismiss procrastination warning')}
    ${toast('Physics', 'Lab report due tomorrow — no study time blocked.', 'Dismiss procrastination warning')}
    ${toast('3 exams within 5 days', 'Consider rebalancing study time.', 'Dismiss exam cluster warning')}
    ${toast('Lecture ended', 'Two lines on what you took away?', 'Dismiss takeaway prompt')}</div>`,
  steps: [reportStep, dismissStep, { expect: 'hidden', target: { role: 'status' }, label: 'every warning is closed' }, { ...reportStep, label: `${REPORT_LABEL}, after closing` }],
});
scenario('dock-empty', { css: DOCK_CSS, body: '<div class="fc-view-harness"></div><div class="dock"></div>', steps: [dismissStep, reportStep] });

// ---------------------------------------------------------------- run
let server, outDir, report;

before(async () => {
  server = http.createServer((req, res) => {
    const html = pages.get(new URL(req.url, 'http://x').pathname);
    if (!html) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  outDir = mkdtempSync(path.join(os.tmpdir(), 'verify-checks-test-'));
  const plan = { settle: 50, expectTimeout: 300, cases: scenarios.map(({ name, path: p, steps, routes }) => ({ name, path: p, steps, routes })) };
  report = await runPlans([{ file: 'checks', plan }], { outDir, base: `http://127.0.0.1:${server.address().port}`, clockDate: SEED, log: () => {} });
}, { timeout: 300000 });

after(() => {
  server?.close();
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

describe('repaired checks', () => {
  for (const s of scenarios) {
    it(s.fails ? `${s.name}: fails on the defect` : `${s.name}: passes on the fixed markup`, () => {
      const c = report.cases.find((x) => x.name === s.name);
      assert.equal(c.error, undefined, c.error);
      const checks = c.checks.filter((k) => k.label);
      const show = (k) => `${k.label}: ${k.status} (${k.detail})`;
      if (s.fails) {
        // Only the listed checks are held to the defect; the others may go either way.
        for (const l of s.fails) {
          const k = checks.find((x) => x.label === l);
          assert.ok(k, `no check "${l}" ran`);
          assert.equal(k.status, 'fail', show(k));
        }
      } else {
        assert.deepEqual(checks.filter((k) => k.status !== 'pass').map(show), []);
        assert.equal(checks.length, s.steps.filter((x) => x.expect).length, 'every check ran');
      }
    });
  }
});

describe('the calendar dock warnings', () => {
  const detail = (name, label) => report.cases.find((x) => x.name === name).checks.find((k) => k.label === label).detail;
  it('the report-only check names what covers the grid centre, and passes', () => {
    assert.match(detail('dock-warnings', REPORT_LABEL), /covered by: Numerical Methods Problem Set 5 due today/);
  });
  it('closes every warning with its own button, then the centre is clear', () => {
    assert.match(detail('dock-warnings', `${REPORT_LABEL}, after closing`), /the grid centre is clear/);
  });
  it('is a no-op when there are no warnings', () => {
    assert.match(detail('dock-empty', REPORT_LABEL), /the grid centre is clear/);
  });
});
