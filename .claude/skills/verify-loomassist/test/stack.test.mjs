// Lifecycle test with stub services on free ports: launch, doctor, refusal on a busy port, cleanup.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { isAlive, loopbackFree } from '../scripts/lib/proc.mjs';
import { doctor, down, pointerPath, up } from '../scripts/lib/stack.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const stub = path.join(here, 'stub-service.mjs');

const freePort = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

async function makeDb(file, rows) {
  process.removeAllListeners('warning');
  const { DatabaseSync } = await import('node:sqlite');
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE event (id INTEGER PRIMARY KEY, start_time TEXT, last_modified TEXT, deleted_at TEXT)');
  const ins = db.prepare('INSERT INTO event (id, start_time, last_modified, deleted_at) VALUES (?, ?, ?, ?)');
  for (const r of rows) ins.run(r.id, r.start_time, r.last_modified, r.deleted_at ?? null);
  db.close();
}

const stubService = (name, port, dbArg) => ({
  name, command: process.execPath, args: [stub, String(port), dbArg], cwd: here, env: { ...process.env }, port,
  ready: { url: `http://127.0.0.1:${port}/calendars/`, json: true, timeoutMs: 15000 },
});

let tmp, home, runDir, realDb, tempDb, services, state;
// The default home may hold the pointer of a stack someone is running. These tests use their own
// home and only ever read the default pointer, to prove they left it alone.
const livePointer = path.join(os.tmpdir(), 'loom-verify', 'current.json');
const snapshot = () => (existsSync(livePointer) ? readFileSync(livePointer, 'utf8') : null);
const liveBefore = snapshot();

before(async () => {
  tmp = mkdtempSync(path.join(os.tmpdir(), 'verify-stack-test-'));
  home = path.join(tmp, 'home');
  process.env.LOOM_VERIFY_DIR = home;
  runDir = path.join(tmp, 'run');
  realDb = path.join(tmp, 'checkout', 'backend-api', 'loom.sqlite3');
  mkdirSync(path.dirname(realDb), { recursive: true });
  writeFileSync(realDb, 'the user real database bytes');
  tempDb = path.join(runDir, 'data', 'loom.sqlite3');
  const [p1, p2] = [await freePort(), await freePort()];
  services = [stubService('backend', p1, tempDb), stubService('vite', p2, '-')];
  const seed = () => makeDb(tempDb, [
    { id: 1, start_time: '2026-12-07T09:00:00', last_modified: '2026-12-09T10:00:00.123456' },
    { id: 2, start_time: '2026-12-08T14:00:00', last_modified: '2026-12-09T10:00:00.123456' },
    { id: 3, start_time: '2026-12-09T11:00:00', last_modified: '2026-12-09T10:00:00.123456', deleted_at: '2026-12-09' },
  ]);
  state = await up({ runDir, realDb, services, seed, api: `http://127.0.0.1:${p1}`, base: `http://127.0.0.1:${p2}`, extra: { tempDb } });
}, { timeout: 120000 });

after(async () => {
  if (runDir) await down({ runDir });
  delete process.env.LOOM_VERIFY_DIR;
  rmSync(tmp, { recursive: true, force: true });
}, { timeout: 120000 });

describe('up', () => {
  it('starts every service and records the pids it owns', () => {
    assert.equal(state.services.length, 2);
    for (const s of state.services) assert.ok(isAlive(s.pid), `${s.name} alive`);
  });
  it('points at the run from its own home, LOOM_VERIFY_DIR', () => {
    assert.equal(pointerPath(), path.join(home, 'current.json'));
    assert.equal(JSON.parse(readFileSync(pointerPath(), 'utf8')).runDir, runDir);
  });
  it('refuses to start over a port that is already in use', async () => {
    await assert.rejects(up({ runDir: path.join(tmp, 'second'), realDb, services, api: '', base: '' }), /port \d+ is in use by pid \d+/);
  });
});

describe('doctor', () => {
  it('passes while our processes own their ports, the backend serves the temp database and the real one is untouched', async () => {
    const rows = await doctor({ state });
    const bad = rows.filter((r) => r.status !== 'ok');
    assert.deepEqual(bad, []);
    const serves = rows.find((r) => r.name === 'backend serves the temp database');
    assert.match(serves.detail, /api 2 events (\w+), loom\.sqlite3 2 events \1/);
  });
  it('fails when the backend serves a different database', async () => {
    const other = path.join(tmp, 'other.sqlite3');
    await makeDb(other, [{ id: 1, start_time: '2026-12-07T09:00:00', last_modified: 'another seed' }]);
    const rows = await doctor({ state: { ...state, tempDb: other } });
    assert.equal(rows.find((r) => r.name === 'backend serves the temp database').status, 'fail');
  });
  it('fails when the real database changes', async () => {
    const changed = { ...state, realDb: { path: realDb, before: { ...state.realDb.before, 'loom.sqlite3': { exists: true, size: 1, sha256: 'x' } } } };
    const rows = await doctor({ state: changed });
    assert.equal(rows.find((r) => r.name === 'real database untouched').status, 'fail');
  });
});

describe('down', () => {
  it('stops only what it started, keeps the evidence, removes scratch data, and is safe to repeat', async () => {
    const pids = state.services.map((s) => s.pid);
    const result = await down({ runDir });
    assert.deepEqual(result.stopped.length, 2);
    assert.equal(result.realDbUnchanged, true);
    for (const pid of pids) assert.equal(isAlive(pid), false);
    for (const s of services) assert.ok(await loopbackFree(s.port), `port ${s.port} free`);
    assert.equal(existsSync(path.join(runDir, 'data')), false);
    assert.match(readFileSync(path.join(runDir, 'evidence', 'logs', 'backend.log'), 'utf8'), /stub listening/);
    assert.equal(JSON.parse(readFileSync(path.join(runDir, 'evidence', 'real-db.json'), 'utf8')).unchanged, true);
    assert.equal(readFileSync(realDb, 'utf8'), 'the user real database bytes');
    assert.equal(existsSync(pointerPath()), false, 'down removes its own pointer');
    const again = await down({ runDir });
    assert.deepEqual(again.stopped, []);
  });
  it('reports a real database that changed while the app ran', async () => {
    const run2 = path.join(tmp, 'run2');
    const port = await freePort();
    await up({ runDir: run2, realDb, services: [stubService('backend', port, '-')], api: '', base: '' });
    writeFileSync(realDb, 'written by someone');
    const result = await down({ runDir: run2 });
    assert.equal(result.realDbUnchanged, false);
  });
  it('never touches the pointer in the default home', () => {
    assert.equal(snapshot(), liveBefore);
  });
});
