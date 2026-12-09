// The launch check of "up" against a page that gates its first launch the way App.tsx does.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { runPlans } from '../scripts/lib/driver.mjs';
import { smokePlan } from '../scripts/verify.mjs';

// A first launch without loom:onboarded goes to /onboarding, as Shell's first-launch redirect does.
// The shell then asks for a weekly review that does not exist yet, a 404 the screens plan allows.
const ROOT = `<!doctype html><html lang="en"><body><script>
  if (!localStorage.getItem('loom:onboarded')) location.replace('/onboarding');
  else { document.body.innerHTML = '<nav aria-label="App navigation"><button>Calendar</button></nav>'; fetch('/reviews/weekly?week_start=2026-11-30'); }
</script></body></html>`;
const ONBOARDING = '<!doctype html><html lang="en"><body><main><h1>Welcome to LoomAssist</h1><p>Step 1 of 4</p></main></body></html>';

let server, base, outDir;

before(async () => {
  server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    if (p === '/favicon.ico') { res.writeHead(204).end(); return; }
    const page = { '/': ROOT, '/onboarding': ONBOARDING }[p];
    if (!page) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  outDir = mkdtempSync(path.join(os.tmpdir(), 'verify-smoke-test-'));
});

after(() => {
  server?.close();
  if (outDir) rmSync(outDir, { recursive: true, force: true });
});

const failed = (c) => c.checks.filter((k) => k.status !== 'pass');
const runSmoke = async (plan) => (await runPlans([{ file: 'smoke', plan }], { outDir, base, log: () => {} })).cases[0];

// Each Chrome command has its own deadline (cdp.mjs); this caps a whole run.
const CAPPED = { timeout: 120000 };

describe('the launch check', () => {
  it('reaches the shell on a first launch that would show onboarding, and passes its allowed 404', CAPPED, async () => {
    const c = await runSmoke(smokePlan());
    assert.equal(c.status, 'pass', JSON.stringify(failed(c)));
  });
  it('fails on that page without the onboarding seed, so the page models the gate', CAPPED, async () => {
    const plan = smokePlan();
    const c = await runSmoke({ ...plan, storage: {}, cases: plan.cases.map((x) => ({ ...x, steps: x.steps.map((s) => ({ ...s, timeout: 2000 })) })) });
    assert.equal(c.status, 'fail');
    assert.deepEqual(failed(c).map((k) => k.kind), ['visible']);
  });
  it('fails on that page without the allow list, so the page issues the 404', CAPPED, async () => {
    const c = await runSmoke({ ...smokePlan(), allow: undefined });
    assert.equal(c.status, 'fail');
    assert.match(failed(c).map((k) => k.detail).join('\n'), /\/reviews\/weekly\?.* -> 404/);
  });
});
