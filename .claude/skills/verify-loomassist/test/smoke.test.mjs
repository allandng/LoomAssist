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
const ROOT = `<!doctype html><html lang="en"><body><script>
  if (!localStorage.getItem('loom:onboarded')) location.replace('/onboarding');
  else document.body.innerHTML = '<nav aria-label="App navigation"><button>Calendar</button></nav>';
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

describe('the launch check', () => {
  it('reaches the shell on a first launch that would show onboarding', async () => {
    const r = await runPlans([{ file: 'smoke', plan: smokePlan() }], { outDir, base, log: () => {} });
    const c = r.cases[0];
    assert.equal(c.status, 'pass', JSON.stringify(c.checks.filter((k) => k.status !== 'pass')));
  });
  it('fails on that page without the onboarding seed, so the page models the gate', async () => {
    const plan = smokePlan();
    const bare = { cases: plan.cases.map((c) => ({ ...c, steps: c.steps.map((s) => ({ ...s, timeout: 2000 })) })) };
    const r = await runPlans([{ file: 'smoke', plan: bare }], { outDir, base, log: () => {} });
    assert.equal(r.cases[0].status, 'fail');
  });
});
