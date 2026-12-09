// Static server for the driver fixture on a free port: pages from ./fixture plus three API routes.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixture');

export function startFixtureServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/data') return json(res, 200, { n: 1 });
    if (url.pathname === '/api/save' && req.method === 'POST') return json(res, 200, { ok: true });
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^[\w-]+\.html$/.test(file)) { res.writeHead(404).end('not found'); return; }
    try {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(readFileSync(path.join(dir, file)));
    } catch { res.writeHead(404).end('not found'); }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` })));
}

function json(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body)); }

export const fixturePlanPath = path.join(dir, 'plan.json');
