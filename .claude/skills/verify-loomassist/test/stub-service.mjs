// Stand-in for the backend or Vite in the lifecycle test: node stub-service.mjs <port> <sqlite path or ->
import http from 'node:http';

const [port, dbPath] = process.argv.slice(2);
let db = null;
if (dbPath && dbPath !== '-') {
  process.removeAllListeners('warning');
  const { DatabaseSync } = await import('node:sqlite');
  db = new DatabaseSync(dbPath, { readOnly: true });
}
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const json = (v) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(v));
  if (url.pathname === '/calendars/') return json([{ id: 1, name: 'Work' }]);
  if (url.pathname === '/events/') {
    const limit = Number(url.searchParams.get('limit') ?? 100), skip = Number(url.searchParams.get('skip') ?? 0);
    return json(db ? db.prepare('SELECT id, start_time, last_modified FROM event WHERE deleted_at IS NULL LIMIT ? OFFSET ?').all(limit, skip) : []);
  }
  res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><div id="root"></div>');
}).listen(Number(port), '127.0.0.1', () => console.log(`stub listening on ${port}`));
