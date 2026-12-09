#!/usr/bin/env node
// Use LoomAssist like a user: launch it on a seeded temp database, drive it in Chrome, keep the evidence.
// node verify.mjs <doctor|up|run|down|all|lint> [options]. Run with --help for the options.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runPlans } from './lib/driver.mjs';
import { lintSkill } from './lib/lint.mjs';
import { isAlive } from './lib/proc.mjs';
import {
  appEnv, currentRunDir, dbFingerprint, doctor, down, findPython, formatDoctor, loomServices, readState, repoPaths, seedLoom, seedWeek, up,
} from './lib/stack.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillDir = path.resolve(here, '..');
const defaultRepo = path.resolve(skillDir, '..', '..', '..');
const BASE = 'http://localhost:5173';
const API = 'http://127.0.0.1:8000';

const HELP = `usage: node verify.mjs <command> [options]

commands
  doctor   check Node, Chrome, Python, ports; after "up" also check the running stack
  up       seed a temp database and start the backend (127.0.0.1:8000) and Vite (127.0.0.1:5173)
  run      drive the running app with the plans and write report.json, summary.txt and shots
  down     stop only the processes "up" started and compare the real database hash
  all      up, doctor, run, down. Always runs down
  lint     check the plans and the feature map without launching anything

options
  --repo <dir>          checkout to verify (default: the one holding this skill)
  --python <exe>        backend interpreter (default: backend-api venv, or the main worktree's)
  --seed-today <date>   YYYY-MM-DD for LOOM_SEED_TODAY and the browser clock (default: today, or Saturday on a Sunday)
  --backend-only        "up" starts only the backend (for verify-loomassist-mcp)
  --run-dir <dir>       state and evidence folder (default: a new folder under the temp dir)
  --plans <a,b>         plan names under plans/ (default: every plan)
  --only <text>         run only cases whose id contains this text
  --variants <list>     override variants, for example dark@1280x820,light@960x640
  --headed              show the browser
`;

const OPTIONS = {
  repo: { type: 'string' }, python: { type: 'string' }, 'seed-today': { type: 'string' }, 'backend-only': { type: 'boolean' },
  'run-dir': { type: 'string' }, plans: { type: 'string' }, only: { type: 'string' }, variants: { type: 'string' },
  headed: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
};
let opt = {};

const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-');

// Plan strings may name the seeded week: {{TODAY}}, {{MON}} ... {{SUN}} as YYYY-MM-DD.
export function weekVars(seedToday) {
  const [y, m, d] = seedToday.split('-').map(Number);
  const today = new Date(y, m - 1, d);
  const monday = new Date(y, m - 1, d - ((today.getDay() + 6) % 7));
  const vars = { TODAY: seedToday };
  ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].forEach((k, i) => { vars[k] = localDate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)); });
  return vars;
}

export function fillVars(value, vars) {
  if (typeof value === 'string') return value.replace(/\{\{(\w+)\}\}/g, (all, k) => { if (!(k in vars)) throw new Error(`unknown plan variable ${all}`); return vars[k]; });
  if (Array.isArray(value)) return value.map((v) => fillVars(v, vars));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillVars(v, vars)]));
  return value;
}

function loadPlans(names) {
  const dir = path.join(skillDir, 'plans');
  const all = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
  const pick = names ? names.split(',').map((s) => s.trim()) : all;
  for (const n of pick) if (!all.includes(n)) throw new Error(`no plan "${n}" in ${dir}. Plans: ${all.join(', ')}`);
  const loaded = pick.map((n) => ({ file: path.join(dir, `${n}.json`), plan: JSON.parse(readFileSync(path.join(dir, `${n}.json`), 'utf8')) }));
  // Without --plans, a plan's "order" decides: read-only screens run before the flows that change data.
  return names ? loaded : loaded.sort((a, b) => (a.plan.order ?? 99) - (b.plan.order ?? 99) || a.file.localeCompare(b.file));
}

// The launch check opens "/" as the desktop window does, under every plan-level setting of the screens
// plan: its storage marks onboarding done (without loom:onboarded a first launch goes to /onboarding),
// and its allow list covers the requests the app is known to fail.
export function smokePlan() {
  return { ...loadPlans('screens')[0].plan, cases: [{ name: 'smoke', path: '/', steps: [{ expect: 'visible', target: { role: 'navigation', name: 'App navigation' }, timeout: 30000, label: 'the shell renders' }] }] };
}

// The real today, except on a Sunday. The seed lays out Monday to Sunday, the calendar shows Sunday to
// Saturday, so on a Sunday the calendar would open on the week after the seeded Monday.
export function defaultSeedDay(now = new Date()) {
  return localDate(now.getDay() === 0 ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1) : now);
}

function checkSeedToday(v) {
  const [y, m, d] = String(v).split('-').map(Number);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || localDate(new Date(y, m - 1, d)) !== v) throw new Error(`--seed-today must be YYYY-MM-DD, got ${v}`);
  return v;
}

async function cmdDoctor() {
  const runDir = currentRunDir(opt['run-dir']);
  const state = runDir && existsSync(path.join(runDir, 'state.json')) ? readState(runDir) : null;
  const live = state && !state.stoppedAt;
  const repo = path.resolve(opt.repo ?? state?.repo ?? defaultRepo);
  const python = findPython(repo, opt.python);
  const rows = await doctor({ state: live ? state : null, repo, python, services: live ? [] : loomServices({ repo, python, env: {} }) });
  if (live && state.tempDb && state.seedMonday) {
    const w = await seedWeek(state.tempDb);
    rows.push({ status: w.monday === state.seedMonday ? 'ok' : 'fail', name: 'seed laid out on the seeded week',
      detail: w.monday === state.seedMonday ? `Sprint Planning on ${w.monday}` : `Sprint Planning on ${w.monday ?? 'no row'}, want ${state.seedMonday}. seed_demo.py may predate LOOM_SEED_TODAY (40900b9)` });
  }
  const text = formatDoctor(rows);
  console.log(text);
  if (live) writeFileSync(path.join(state.evidence, `doctor-${stamp()}.txt`), `${text}\n`);
  const bad = rows.filter((r) => r.status !== 'ok').length;
  console.log(`DOCTOR: ${bad ? 'FAIL' : 'PASS'}  ${rows.length - bad}/${rows.length} ok`);
  return bad ? 1 : 0;
}

async function cmdUp() {
  const repo = path.resolve(opt.repo ?? defaultRepo);
  const python = findPython(repo, opt.python);
  const seedToday = checkSeedToday(opt['seed-today'] ?? defaultSeedDay());
  const backendOnly = !!opt['backend-only'];
  const pre = await doctor({ repo, python, services: loomServices({ repo, python, env: {} }).filter((s) => !backendOnly || s.name === 'backend') });
  const bad = pre.filter((r) => r.status !== 'ok' && !(backendOnly && /frontend deps|chrome/.test(r.name)));
  if (bad.length) { console.log(formatDoctor(pre)); throw new Error('environment not ready, see the FAIL lines above'); }

  const runDir = path.resolve(opt['run-dir'] ?? path.join(os.tmpdir(), 'loom-verify', `run-${stamp()}`));
  const env = appEnv(runDir, seedToday);
  const realDb = repoPaths(repo).realDb;
  if (path.resolve(env.LOOM_DB_PATH).toLowerCase() === path.resolve(realDb).toLowerCase()) throw new Error('refusing to run: the temp database path is the real database');
  const services = loomServices({ repo, python, env }).filter((s) => !backendOnly || s.name === 'backend');
  const vars = weekVars(seedToday);
  console.log(`run dir    ${runDir}`);
  console.log(`seed today ${seedToday} (week ${vars.MON} to ${vars.SUN})`);
  if (!opt['seed-today'] && seedToday !== localDate()) console.log('note       today is a Sunday, so the seed day is Saturday: the calendar week starts on Sunday and would not show the seeded Monday');
  if (seedToday === vars.SUN) console.log('WARN: the seed day is a Sunday. The calendar week starts on Sunday, so week checks miss the seeded Monday. Pass --seed-today with a weekday.');
  console.log(`temp db    ${env.LOOM_DB_PATH}`);
  console.log(`real db    ${realDb} (hashed, never opened)`);
  const state = await up({
    runDir, repo, realDb, services, api: API, base: backendOnly ? null : BASE, seedToday,
    seed: ({ logFile }) => seedLoom({ repo, python, env, logFile }),
    extra: { tempDb: env.LOOM_DB_PATH, seedMonday: vars.MON, backendOnly, python },
  });
  const fp = await dbFingerprint(state.tempDb);
  for (const s of state.services) console.log(`started    ${s.name} pid ${s.pid} on port ${s.port}, log ${s.log}`);
  console.log(`seeded     ${fp.events} events`);
  if (!backendOnly) {
    const smokeDir = path.join(state.evidence, 'smoke');
    const r = await runPlans([{ file: 'smoke', plan: smokePlan() }], { outDir: smokeDir, base: BASE, clockDate: seedToday, profileDir: path.join(runDir, 'chrome-profile'), log: () => {} });
    if (r.result !== 'PASS') {
      await down({ runDir });
      throw new Error(`the app did not render in Chrome. See ${path.join(smokeDir, 'summary.txt')}`);
    }
    console.log(`app        ${BASE} renders the shell`);
  }
  console.log(`UP: ready  api ${API}${backendOnly ? '' : `  app ${BASE}`}`);
  return 0;
}

function liveState() {
  const runDir = currentRunDir(opt['run-dir']);
  if (!runDir || !existsSync(path.join(runDir, 'state.json'))) throw new Error('nothing is running. Run "up" first');
  const state = readState(runDir);
  if (state.stoppedAt) throw new Error(`the run in ${runDir} was stopped. Run "up" again`);
  const dead = state.services.filter((s) => !isAlive(s.pid));
  if (dead.length) throw new Error(`${dead.map((s) => s.name).join(', ')} not running. Check ${state.evidence}\\logs, then "down" and "up"`);
  if (state.backendOnly) throw new Error('this run started only the backend. Run "up" without --backend-only to drive the app');
  return state;
}

async function cmdRun() {
  const state = liveState();
  const plans = loadPlans(opt.plans).map(({ file, plan }) => ({ file, plan: fillVars(plan, weekVars(state.seedToday)) }));
  const outDir = path.join(state.evidence, `run-${stamp()}`);
  mkdirSync(outDir, { recursive: true });
  const report = await runPlans(plans, {
    outDir, base: BASE, clockDate: state.seedToday, headless: !opt.headed, only: opt.only,
    variants: opt.variants?.split(',').map((s) => s.trim()), profileDir: path.join(state.runDir, 'chrome-profile'),
  });
  return report.result === 'PASS' ? 0 : 1;
}

async function cmdDown() {
  const runDir = currentRunDir(opt['run-dir']);
  if (!runDir) { console.log('DOWN: nothing to stop'); return 0; }
  const r = await down({ runDir });
  for (const s of r.stopped) console.log(`stopped    ${s}`);
  if (r.realDbUnchanged !== null) console.log(`real db    ${r.realDbUnchanged ? 'unchanged' : 'CHANGED while the app ran'}`);
  console.log(`evidence   ${r.evidence}`);
  console.log(`DOWN: ${r.realDbUnchanged === false ? 'FAIL' : 'done'}`);
  return r.realDbUnchanged === false ? 1 : 0;
}

async function cmdAll() {
  let code = 0;
  await cmdUp();
  try {
    code = Math.max(code, await cmdDoctor());
    code = Math.max(code, await cmdRun());
  } finally {
    code = Math.max(code, await cmdDown());
  }
  return code;
}

function cmdLint() {
  const { problems, summary } = lintSkill(skillDir);
  for (const p of problems) console.log(`LINT ${p}`);
  console.log(`LINT: ${problems.length ? 'FAIL' : 'PASS'}  ${summary}`);
  return problems.length ? 1 : 0;
}

const commands = { doctor: cmdDoctor, up: cmdUp, run: cmdRun, down: cmdDown, all: cmdAll, lint: cmdLint };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let cmd;
  try {
    const parsed = parseArgs({ allowPositionals: true, options: OPTIONS });
    opt = parsed.values; cmd = parsed.positionals[0];
  } catch (e) { console.error(`${e.message}\n\n${HELP}`); process.exit(2); }
  if (opt.help || !cmd) { console.log(HELP); process.exit(cmd || opt.help ? 0 : 2); }
  if (!commands[cmd]) { console.error(`unknown command "${cmd}"\n\n${HELP}`); process.exit(2); }
  try {
    process.exitCode = await commands[cmd]();
  } catch (e) {
    console.error(`ERROR: ${e.message}`);
    process.exitCode = 2;
  }
}
