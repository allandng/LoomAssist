// A Chrome that stops answering must fail a run within its deadline and say what was waited for.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { connect, launchChrome } from '../scripts/lib/cdp.mjs';

const sockets = new Set();
let mute, stuck;

// A WebSocket server that completes the handshake and then never answers a command.
function muteServer() {
  const server = http.createServer();
  server.on('upgrade', (req, socket) => {
    sockets.add(socket);
    const accept = createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  });
  return server;
}

// A server that takes the connection and never finishes the handshake.
function stuckServer() {
  const server = http.createServer();
  server.on('upgrade', (req, socket) => { sockets.add(socket); });
  return server;
}

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(`ws://127.0.0.1:${server.address().port}/devtools/browser/x`)));

before(async () => {
  mute = { server: muteServer() };
  mute.url = await listen(mute.server);
  stuck = { server: stuckServer() };
  stuck.url = await listen(stuck.server);
});

after(() => {
  for (const s of sockets) s.destroy();
  mute?.server.close();
  stuck?.server.close();
});

describe('deadlines', () => {
  it('a command Chrome never answers rejects in time and names the command', { timeout: 10000 }, async () => {
    const conn = await connect(mute.url, { timeoutMs: 300 });
    const started = Date.now();
    try {
      await assert.rejects(conn.send('Runtime.evaluate', { expression: '1' }), /^Error: Runtime\.evaluate: Chrome sent no answer within 0\.3s$/);
      assert.ok(Date.now() - started < 3000, `took ${Date.now() - started}ms`);
    } finally { conn.close(); }
  });

  it('a socket that never opens rejects in time and names the socket', { timeout: 10000 }, async () => {
    await assert.rejects(connect(stuck.url, { timeoutMs: 300 }), (e) => e.message === `the socket ${stuck.url} did not open within 0.3s`);
  });

  it('a browser that never opens its debugging port fails the launch and names the file it waited for', { timeout: 15000 }, async () => {
    const profileDir = path.join(os.tmpdir(), `verify-cdp-test-${process.pid}`);
    // Node is not Chrome: it exits on Chrome's flags and never writes DevToolsActivePort.
    try {
      await assert.rejects(launchChrome({ chromePath: process.execPath, profileDir, timeoutMs: 500 }),
        (e) => e.message === `Chrome did not write ${path.join(profileDir, 'DevToolsActivePort')} within 0.5s`);
    } finally { rmSync(profileDir, { recursive: true, force: true }); }
  });
});
