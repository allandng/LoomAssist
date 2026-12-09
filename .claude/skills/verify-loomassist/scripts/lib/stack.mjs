// Launch, doctor and cleanup for the app under test. Services are data, so the lifecycle can be
// unit-tested with stub servers. The real database is only ever hashed, never opened.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findChrome } from './cdp.mjs';
import { descendsFrom, isAlive, killTree, loopbackFree, portOwner, waitUntil } from './proc.mjs';

// Run folders and the pointer to the current run live here. LOOM_VERIFY_DIR moves them, so a test
// that starts and stops its own stack never touches the pointer of a stack someone else is running.
export const verifyHome = () => process.env.LOOM_VERIFY_DIR || path.join(os.tmpdir(), 'loom-verify');
export const pointerPath = () => path.join(verifyHome(), 'current.json');

export function repoPaths(repo) {
  return {
    repo,
    backend: path.join(repo, 'backend-api'),
    frontend: path.join(repo, 'frontend-ui', 'src'),
    realDb: path.join(repo, 'backend-api', 'loom.sqlite3'),
    viteBin: path.join(repo, 'frontend-ui', 'src', 'node_modules', 'vite', 'bin', 'vite.js'),
  };
}

// The backend venv lives in the main checkout; a git worktree borrows it.
export function findPython(repo, explicit) {
  const rel = process.platform === 'win32' ? ['backend-api', 'venv', 'Scripts', 'python.exe'] : ['backend-api', 'venv', 'bin', 'python'];
  const tried = [explicit, process.env.LOOM_PYTHON, path.join(repo, ...rel)].filter(Boolean);
  const wt = spawnSync('git', ['-C', repo, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' }).stdout ?? '';
  const main = /^worktree (.+)$/m.exec(wt)?.[1];
  if (main) tried.push(path.join(main, ...rel));
  return tried.find((p) => existsSync(p)) ?? null;
}

// Hash a SQLite file and its -wal/-shm companions by reading bytes. No SQLite connection.
export function fileState(p) {
  const out = {};
  for (const suffix of ['', '-wal', '-shm']) {
    const f = p + suffix;
    out[path.basename(f)] = existsSync(f)
      ? { exists: true, size: statSync(f).size, sha256: createHash('sha256').update(readFileSync(f)).digest('hex') }
      : { exists: false };
  }
  return out;
}

export const sameFileState = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Identity of a database's event set: id, start and last_modified of every live event.
const fingerprint = (rows) => createHash('sha256').update(rows.map((r) => `${r.id}|${r.start_time}|${r.last_modified}`).sort().join('\n')).digest('hex').slice(0, 16);

// Read-only query on the temp database. Never pass the real database here.
async function readDb(dbPath, fn) {
  const warn = process.emitWarning;
  process.emitWarning = (w, ...rest) => (String(w).includes('SQLite') ? undefined : warn.call(process, w, ...rest));
  const { DatabaseSync } = await import('node:sqlite');
  process.emitWarning = warn;
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try { return fn(db); } finally { db.close(); }
}

export const dbFingerprint = (dbPath) => readDb(dbPath, (db) => {
  const rows = db.prepare('SELECT id, start_time, last_modified FROM event WHERE deleted_at IS NULL').all();
  return { events: rows.length, fingerprint: fingerprint(rows) };
});

// The demo seed puts Sprint Planning on the Monday of LOOM_SEED_TODAY's week (40900b9).
export const seedWeek = (dbPath) => readDb(dbPath, (db) => {
  const row = db.prepare("SELECT start_time FROM event WHERE title = 'Sprint Planning' AND deleted_at IS NULL ORDER BY id LIMIT 1").get();
  return { monday: row ? row.start_time.slice(0, 10) : null };
});

export async function apiFingerprint(api) {
  const rows = [];
  for (let skip = 0; ; skip += 500) {
    const r = await fetch(`${api}/events/?limit=500&skip=${skip}`);
    if (!r.ok) throw new Error(`GET /events/ returned ${r.status}`);
    const page = await r.json();
    rows.push(...page);
    if (page.length < 500) break;
  }
  return { events: rows.length, fingerprint: fingerprint(rows) };
}

const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function appEnv(runDir, seedToday) {
  const data = path.join(runDir, 'data');
  return {
    ...process.env,
    LOOM_DATA_DIR: data,
    LOOM_DB_PATH: path.join(data, 'loom.sqlite3'),
    LOOM_JOURNAL_AUDIO_DIR: path.join(data, 'journal_audio'),
    LOOM_CERTS_DIR: path.join(data, 'certs'),
    LOOM_SECRETS_DIR: path.join(data, 'secrets'),
    LOOM_LOG_DIR: path.join(runDir, 'evidence', 'logs', 'app'),
    LOOM_SEED_TODAY: seedToday,
    // Every OS keyring call fails, so connection secrets go to the file fallback in LOOM_SECRETS_DIR
    // and the user's real credential store is never read or written.
    PYTHON_KEYRING_BACKEND: 'keyring.backends.fail.Keyring',
    PYTHONUTF8: '1',
    PYTHONUNBUFFERED: '1',
  };
}

// The two LoomAssist processes. Ports are fixed by the app: the UI calls localhost:8000, and the
// backend's CORS list allows only http://localhost:5173.
export function loomServices({ repo, python, env }) {
  const p = repoPaths(repo);
  return [
    { name: 'backend', command: python, args: ['-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000'], cwd: p.backend, env, port: 8000,
      ready: { url: 'http://127.0.0.1:8000/calendars/', json: true, timeoutMs: 180000 } },
    { name: 'vite', command: process.execPath, args: [p.viteBin, '--host', '127.0.0.1', '--port', '5173', '--strictPort'], cwd: p.frontend, env: { ...process.env }, port: 5173,
      ready: { url: 'http://127.0.0.1:5173/', contains: 'id="root"', timeoutMs: 120000 } },
  ];
}

export function seedLoom({ repo, python, env, logFile }) {
  const r = spawnSync(python, ['seed_demo.py'], { cwd: repoPaths(repo).backend, env, encoding: 'utf8', windowsHide: true, timeout: 300000 });
  writeFileSync(logFile, `${r.stdout ?? ''}${r.stderr ?? ''}`);
  if (r.status !== 0) throw new Error(`seed_demo.py exited ${r.status ?? r.error?.message}. See ${logFile}`);
}

const tail = (file, n = 15) => { try { return readFileSync(file, 'utf8').split(/\r?\n/).slice(-n).join('\n'); } catch { return ''; } };

function startService(svc, logDir) {
  const log = path.join(logDir, `${svc.name}.log`);
  const fd = openSync(log, 'a');
  const child = spawn(svc.command, svc.args, { cwd: svc.cwd, env: svc.env, detached: true, stdio: ['ignore', fd, fd], windowsHide: true });
  closeSync(fd);
  child.unref();
  return { name: svc.name, pid: child.pid, port: svc.port, log, ready: svc.ready };
}

async function probe(ready) {
  try {
    const r = await fetch(ready.url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return false;
    const body = await r.text();
    if (ready.contains && !body.includes(ready.contains)) return false;
    if (ready.json) JSON.parse(body);
    return true;
  } catch { return false; }
}

async function waitReady(rec) {
  const ok = await waitUntil(async () => (!isAlive(rec.pid) ? 'dead' : (await probe(rec.ready)) ? 'ready' : null), rec.ready.timeoutMs ?? 60000, 500);
  if (ok === 'ready') return;
  throw new Error(`${rec.name} ${ok === 'dead' ? 'exited' : `not ready after ${rec.ready.timeoutMs}ms`}. Last log lines from ${rec.log}:\n${tail(rec.log)}`);
}

export const readState = (runDir) => JSON.parse(readFileSync(path.join(runDir, 'state.json'), 'utf8'));
export function currentRunDir(explicit) {
  if (explicit) return explicit;
  const pointer = pointerPath();
  if (!existsSync(pointer)) return null;
  return JSON.parse(readFileSync(pointer, 'utf8')).runDir;
}

// Start every service on a seeded temp database and wait until each is usable.
// Returns the state record; stops whatever it started if any step fails.
export async function up({ runDir, repo, realDb, services, seed, api, base, seedToday = localDate(), extra = {} }) {
  const evidence = path.join(runDir, 'evidence');
  const logDir = path.join(evidence, 'logs');
  mkdirSync(logDir, { recursive: true });
  mkdirSync(path.join(runDir, 'data'), { recursive: true });
  for (const s of services) {
    if (!(await loopbackFree(s.port))) throw new Error(`port ${s.port} is in use${portOwner(s.port) ? ` by pid ${portOwner(s.port)}` : ''}. Stop it, or run "down" for a previous run.`);
  }
  const state = { version: 1, repo, runDir, evidence, api, base, seedToday, startedAt: new Date().toISOString(), realDb: { path: realDb, before: fileState(realDb) }, services: [], ...extra };
  writeFileSync(path.join(runDir, 'state.json'), JSON.stringify(state, null, 2));
  try {
    if (seed) await seed({ logFile: path.join(logDir, 'seed.log') });
    for (const svc of services) {
      const rec = startService(svc, logDir);
      state.services.push(rec);
      writeFileSync(path.join(runDir, 'state.json'), JSON.stringify(state, null, 2));
      await waitReady(rec);
    }
  } catch (e) {
    await down({ runDir });
    throw e;
  }
  mkdirSync(verifyHome(), { recursive: true });
  writeFileSync(pointerPath(), JSON.stringify({ runDir }));
  return state;
}

// Stop only the processes this run started, check the real database, delete scratch state.
// Evidence stays. Safe to run twice.
export async function down({ runDir }) {
  const statePath = path.join(runDir, 'state.json');
  if (!existsSync(statePath)) return { stopped: [], realDbUnchanged: null, evidence: path.join(runDir, 'evidence') };
  const state = readState(runDir);
  const stopped = [];
  for (const s of [...(state.services ?? [])].reverse()) {
    if (isAlive(s.pid)) { killTree(s.pid); stopped.push(`${s.name} pid ${s.pid}`); }
    await waitUntil(async () => !isAlive(s.pid) && (await loopbackFree(s.port)), 15000, 250);
  }
  let realDbUnchanged = null;
  if (state.realDb) {
    const after = fileState(state.realDb.path);
    realDbUnchanged = sameFileState(state.realDb.before, after);
    mkdirSync(state.evidence, { recursive: true });
    writeFileSync(path.join(state.evidence, 'real-db.json'), JSON.stringify({ path: state.realDb.path, before: state.realDb.before, after, unchanged: realDbUnchanged }, null, 2));
  }
  await waitUntil(() => { try { rmSync(path.join(runDir, 'data'), { recursive: true, force: true }); return true; } catch { return false; } }, 10000, 500);
  rmSync(path.join(runDir, 'chrome-profile'), { recursive: true, force: true });
  state.services = (state.services ?? []).map((s) => ({ ...s, stoppedAt: new Date().toISOString() }));
  state.stoppedAt = new Date().toISOString();
  writeFileSync(statePath, JSON.stringify(state, null, 2));
  const pointer = pointerPath();
  if (existsSync(pointer) && JSON.parse(readFileSync(pointer, 'utf8')).runDir === runDir) rmSync(pointer, { force: true });
  return { stopped, realDbUnchanged, evidence: state.evidence };
}

// Read-only checks. Before launch: tools and free ports. After launch: each process is ours,
// answers, and the backend serves the temp database while the real one is unchanged.
export async function doctor({ state, repo, python, services }) {
  const out = [];
  const add = (status, name, detail) => out.push({ status, name, detail });
  const major = Number(process.versions.node.split('.')[0]);
  add(major >= 22 && typeof WebSocket === 'function' ? 'ok' : 'fail', 'node', `${process.version}${major >= 22 ? '' : ', need 22 or later for the built-in WebSocket'}`);
  const chrome = findChrome();
  add(chrome ? 'ok' : 'fail', 'chrome', chrome ?? 'not found. Set CHROME_PATH');
  if (repo) {
    const p = repoPaths(repo);
    add(python ? 'ok' : 'fail', 'python', python ?? 'backend venv not found. Pass --python or set LOOM_PYTHON');
    if (python) {
      const r = spawnSync(python, ['-c', 'import uvicorn, fastapi, sqlmodel'], { cwd: p.backend, encoding: 'utf8', windowsHide: true });
      add(r.status === 0 ? 'ok' : 'fail', 'backend deps', r.status === 0 ? 'uvicorn, fastapi, sqlmodel import' : (r.stderr ?? '').trim().split('\n').at(-1));
    }
    add(existsSync(p.viteBin) ? 'ok' : 'fail', 'frontend deps', existsSync(p.viteBin) ? p.viteBin : `missing. Run: npm ci --prefix "${p.frontend}"`);
  }
  const live = state && !state.stoppedAt ? state.services : [];
  if (!live.length) {
    for (const s of services ?? []) {
      const free = await loopbackFree(s.port);
      add(free ? 'ok' : 'fail', `port ${s.port}`, free ? 'free' : `in use by pid ${portOwner(s.port) ?? 'unknown'}`);
    }
  }
  for (const s of live) {
    const owner = portOwner(s.port);
    const ours = owner && (owner === s.pid || descendsFrom(owner, s.pid));
    add(isAlive(s.pid) && ours ? 'ok' : 'fail', `${s.name} process`, `pid ${s.pid} ${isAlive(s.pid) ? 'alive' : 'dead'}, port ${s.port} owned by ${owner ?? 'nobody'}`);
    const answers = await probe(s.ready);
    add(answers ? 'ok' : 'fail', `${s.name} answers`, `${s.ready.url} ${answers ? 'ok' : 'no usable answer'}`);
  }
  if (state?.tempDb && live.length) {
    try {
      const [fromApi, fromFile] = [await apiFingerprint(state.api), await dbFingerprint(state.tempDb)];
      add(fromApi.fingerprint === fromFile.fingerprint ? 'ok' : 'fail', 'backend serves the temp database',
        `api ${fromApi.events} events ${fromApi.fingerprint}, ${path.basename(state.tempDb)} ${fromFile.events} events ${fromFile.fingerprint}`);
    } catch (e) { add('fail', 'backend serves the temp database', e.message); }
  }
  if (state?.realDb) {
    const same = sameFileState(state.realDb.before, fileState(state.realDb.path));
    add(same ? 'ok' : 'fail', 'real database untouched', `${state.realDb.path} ${same ? 'matches the hash taken before launch' : 'CHANGED since launch'}`);
  }
  return out;
}

export const formatDoctor = (rows) => rows.map((r) => `${r.status.toUpperCase().padEnd(4)} ${r.name.padEnd(34)} ${r.detail}`).join('\n');
