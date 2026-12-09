// Chrome over the DevTools protocol with no dependencies: Node's built-in WebSocket and fetch.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isAlive, killTree, sleep, waitUntil } from './proc.mjs';

export function findChrome() {
  const env = process.env.CHROME_PATH;
  if (env && existsSync(env)) return env;
  const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local');
  const candidates = {
    win32: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ],
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
  }[process.platform] ?? [];
  return candidates.find((p) => existsSync(p)) ?? null;
}

// Every wait on Chrome has a deadline, so a stuck browser fails the run and names what it waited for.
export const CDP_TIMEOUT_MS = 30000;

// Launch Chrome with its own profile folder and a debugging port the OS picks.
// The port is read back from DevToolsActivePort, so two runs never collide.
export async function launchChrome({ chromePath = findChrome(), profileDir, headless = true, args = [], timeoutMs = CDP_TIMEOUT_MS } = {}) {
  if (!chromePath) throw new Error('Chrome not found. Set CHROME_PATH to chrome.exe.');
  mkdirSync(profileDir, { recursive: true });
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  rmSync(portFile, { force: true });
  const proc = spawn(chromePath, [
    ...(headless ? ['--headless=new'] : []),
    '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-extensions',
    '--hide-scrollbars', '--force-color-profile=srgb', '--mute-audio',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--window-size=1280,820', '--lang=en-US', ...args, 'about:blank',
  ], { stdio: 'ignore', windowsHide: true, detached: process.platform !== 'win32' });
  const ws = await waitUntil(() => {
    if (!existsSync(portFile)) return null;
    const [port, wsPath] = readFileSync(portFile, 'utf8').split(/\r?\n/);
    return port && wsPath ? `ws://127.0.0.1:${port}${wsPath}` : null;
  }, timeoutMs, 100);
  if (!ws) { killTree(proc.pid); throw new Error(`Chrome did not write ${portFile} within ${timeoutMs / 1000}s`); }
  let conn, version;
  try {
    conn = await connect(ws, { timeoutMs });
    version = await conn.send('Browser.getVersion');
  } catch (e) {
    conn?.close();
    killTree(proc.pid);
    throw e;
  }
  return {
    proc, conn, version: version.product, profileDir,
    async close() {
      try { await Promise.race([conn.send('Browser.close'), sleep(3000)]); } catch { /* already closing */ }
      conn.close();
      if (!(await waitUntil(() => !isAlive(proc.pid), 5000))) killTree(proc.pid);
      await waitUntil(() => { try { rmSync(profileDir, { recursive: true, force: true }); return true; } catch { return false; } }, 5000, 250);
    },
  };
}

// One browser-level socket. Page sessions are flattened: each message carries its sessionId.
export async function connect(wsUrl, { timeoutMs = CDP_TIMEOUT_MS } = {}) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    const timer = setTimeout(() => { rej(new Error(`the socket ${wsUrl} did not open within ${timeoutMs / 1000}s`)); ws.close(); }, timeoutMs);
    ws.addEventListener('open', () => { clearTimeout(timer); res(); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(timer); rej(new Error(`cannot connect to ${wsUrl}`)); }, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id !== undefined) {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.reject(new Error(`${p.method}: ${m.error.message}${m.error.data ? ` (${m.error.data})` : ''}`));
      else p.resolve(m.result);
    } else for (const fn of listeners) fn(m);
  });
  ws.addEventListener('close', () => { for (const p of pending.values()) p.reject(new Error(`${p.method}: connection closed`)); pending.clear(); });
  return {
    send(method, params = {}, sessionId) {
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`${method}: Chrome sent no answer within ${timeoutMs / 1000}s`));
        }, timeoutMs);
        const done = (fn) => (v) => { clearTimeout(timer); fn(v); };
        pending.set(id, { resolve: done(resolve), reject: done(reject), method });
        try { ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); }
        catch (e) { pending.delete(id); done(reject)(new Error(`${method}: ${e.message}`)); }
      });
    },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    close() { try { ws.close(); } catch { /* closed */ } },
  };
}
