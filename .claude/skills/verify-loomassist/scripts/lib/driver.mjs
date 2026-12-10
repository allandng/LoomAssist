import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchChrome } from './cdp.mjs';
import { sleep } from './proc.mjs';

export const ACTIONS = ['goto', 'click', 'dblclick', 'rightclick', 'type', 'press', 'hover', 'drag', 'scroll', 'wait', 'route', 'screenshot'];
export const EXPECTS = ['visible', 'hidden', 'inViewport', 'notCovered', 'notClipped', 'contrast', 'text', 'url', 'focusWithin', 'js', 'request', 'style', 'box'];
export const LOCATOR_KEYS = ['role', 'text', 'css', 'label', 'placeholder', 'testid'];
const ROLE_ALIASES = { button: ['button', 'toggleButton', 'popUpButton'] };

export const stepKind = (s) => (s.expect ? `expect:${s.expect}` : ACTIONS.find((a) => a in s) ?? 'unknown');
const REGEX_FORM = /^\/(.+)\/([dgimsuvy]*)$/s;
const isRegex = (v) => typeof v === 'string' && REGEX_FORM.test(v);
const fromForm = (v) => { const m = REGEX_FORM.exec(v); return new RegExp(m[1], m[2]); };
const pattern = (v) => (isRegex(v) ? fromForm(v) : new RegExp(v));

export function describeLocator(loc) {
  if (!loc) return 'page';
  const key = LOCATOR_KEYS.find((k) => k in loc);
  let s = key === 'role' ? `role=${loc.role}${loc.name !== undefined ? ` name=${JSON.stringify(loc.name)}` : ''}${loc.level ? ` level=${loc.level}` : ''}` : `${key}=${JSON.stringify(loc[key])}`;
  if (loc.nth !== undefined) s += ` nth=${loc.nth}`;
  if (loc.within) s += ` within(${describeLocator(loc.within)})`;
  return s;
}

export function parseVariant(v) {
  const m = /^([a-z-]+)@(\d+)x(\d+)$/.exec(v);
  if (!m) throw new Error(`variant "${v}" is not theme@WIDTHxHEIGHT`);
  return { key: v, theme: m[1], width: Number(m[2]), height: Number(m[3]), size: `${m[2]}x${m[3]}` };
}

export function expandPlan(plan, { only, variants } = {}) {
  const sets = plan.variants ?? {};
  const out = [];
  for (const c of plan.cases) {
    const list = Array.isArray(c.variants) ? c.variants : sets[c.variants ?? 'default'] ?? ['dark@1280x820'];
    for (const key of list) {
      const id = `${c.name}@${key}`;
      if (only && !new RegExp(only).test(id)) continue;
      if (variants && !variants.includes(key)) continue;
      out.push({ ...c, id, variant: parseVariant(key) });
    }
  }
  return out;
}

const stepApplies = (s, v) => !s.only || [].concat(s.only).some((t) => t === v.theme || t === v.size || t === v.key);

const LIB = String.raw`
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const rx = (v) => { const m = typeof v === 'string' && /^\/(.+)\/([dgimsuvy]*)$/s.exec(v); return m ? new RegExp(m[1], m[2]) : null; };
const matches = (v, s) => { const r = rx(v); return r ? r.test(s) : s === v; };
const area = (r) => r.width * r.height;
const vw = () => document.documentElement.clientWidth || innerWidth;
const vh = () => document.documentElement.clientHeight || innerHeight;
const effective = (el) => {
  if (!(el instanceof Element)) return el;
  const r = el.getBoundingClientRect();
  if ((area(r) < 1 || getComputedStyle(el).opacity === '0') && el.labels && el.labels.length) {
    const lab = [...el.labels].find((l) => area(l.getBoundingClientRect()) >= 1);
    if (lab) return lab;
  }
  return el;
};
const describe = (el) => {
  if (!(el instanceof Element)) return String(el);
  let s = el.tagName.toLowerCase();
  if (el.id) s += '#' + el.id;
  const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
  if (cls) s += '.' + cls;
  const label = el.getAttribute('aria-label') || norm(el.textContent).slice(0, 40);
  return label ? s + ' "' + label + '"' : s;
};
const isVisible = (raw) => {
  const el = effective(raw);
  if (!el || !el.isConnected) return false;
  if (area(el.getBoundingClientRect()) < 1) return false;
  if (getComputedStyle(el).visibility !== 'visible') return false;
  for (let a = el; a; a = a.parentElement) if (getComputedStyle(a).opacity === '0') return false;
  return true;
};
const rectOf = (el) => { const r = effective(el).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
const visibleRect = (el) => {
  const r = rectOf(el);
  const x1 = Math.max(r.x, 0), y1 = Math.max(r.y, 0), x2 = Math.min(r.x + r.width, vw()), y2 = Math.min(r.y + r.height, vh());
  return x2 > x1 && y2 > y1 ? { x: x1, y: y1, width: x2 - x1, height: y2 - y1 } : null;
};
const clipInfo = (raw) => {
  const el = effective(raw);
  const r = el.getBoundingClientRect();
  const out = { rect: { x: r.x, y: r.y, width: r.width, height: r.height }, viewport: { width: vw(), height: vh() }, problems: [] };
  const t = 0.5;
  if (r.left < -t || r.top < -t || r.right > vw() + t || r.bottom > vh() + t) out.problems.push('outside the viewport');
  for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
    const cs = getComputedStyle(a);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const c = a.getBoundingClientRect();
    const left = c.left + a.clientLeft, top = c.top + a.clientTop;
    const right = left + a.clientWidth, bottom = top + a.clientHeight;
    const cut = [];
    if (cs.overflowX !== 'visible' && r.left < left - t) cut.push('left ' + Math.round(left - r.left) + 'px');
    if (cs.overflowX !== 'visible' && r.right > right + t) cut.push('right ' + Math.round(r.right - right) + 'px');
    if (cs.overflowY !== 'visible' && r.top < top - t) cut.push('top ' + Math.round(top - r.top) + 'px');
    if (cs.overflowY !== 'visible' && r.bottom > bottom + t) cut.push('bottom ' + Math.round(r.bottom - bottom) + 'px');
    if (cut.length) out.problems.push('clipped by ' + describe(a) + ' (' + cut.join(', ') + ')');
  }
  return out;
};
const hides = (v) => v === 'hidden' || v === 'clip';
const scrolls = (v) => v === 'auto' || v === 'scroll';
const shortName = (el) => { const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : ''; return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : ''); };
const clientBox = (a) => { const c = a.getBoundingClientRect(); const left = c.left + a.clientLeft, top = c.top + a.clientTop; return { left, top, right: left + a.clientWidth, bottom: top + a.clientHeight }; };
// The boxes an element's content paints: its text and its child elements, descending only through
// children that show their own overflow. A child that clips or scrolls owns what lies inside it.
const contentBoxes = (el) => {
  const out = [];
  const visit = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3 && c.textContent.trim()) {
        const g = document.createRange(); g.selectNodeContents(c);
        out.push(...[...g.getClientRects()].filter((r) => area(r) >= 1));
      } else if (c.nodeType === 1) {
        const cs = getComputedStyle(c);
        if (cs.display === 'none' || cs.position === 'fixed') continue;
        const r = c.getBoundingClientRect();
        if (cs.visibility === 'visible' && area(r) >= 1) out.push(r);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') visit(c);
      }
    }
  };
  visit(el);
  return out;
};
const sideCuts = (boxes, c, axes) => {
  const px = { left: 0, right: 0, top: 0, bottom: 0 };
  for (const r of boxes) {
    if (axes.x) { px.left = Math.max(px.left, c.left - r.left); px.right = Math.max(px.right, r.right - c.right); }
    if (axes.y) { px.top = Math.max(px.top, c.top - r.top); px.bottom = Math.max(px.bottom, r.bottom - c.bottom); }
  }
  return px;
};
const clipText = (el) => (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)
  ? (el.getAttribute('aria-label') || el.name || el.tagName.toLowerCase()) + ' ' + JSON.stringify(el.value)
  : JSON.stringify(norm(el.textContent).slice(0, 60) || shortName(el)));
// Content cut by the element's own box or by an ancestor that hides overflow, more than 1px on a side.
// The walk up stops at the boundary (inclusive) and, per axis, at the first box a user can scroll.
const clipCuts = (raw, opt) => {
  const el = effective(raw);
  const stop = opt.boundary ? el.closest(opt.boundary) : null;
  if (opt.boundary && !stop) return { error: 'no element at or above ' + shortName(el) + ' matches boundary ' + JSON.stringify(opt.boundary) };
  const cs = getComputedStyle(el);
  const own = { x: hides(cs.overflowX), y: hides(cs.overflowY) };
  const cuts = [];
  let ellipsis = false;
  const add = (px, by) => { for (const side in px) if (px[side] > 1) cuts.push({ by, side, px: Math.round(px[side] * 10) / 10 }); };
  if (own.x || own.y) {
    const px = sideCuts(contentBoxes(el), clientBox(el), own);
    if (own.x) px.right = Math.max(px.right, el.scrollWidth - el.clientWidth);
    if (own.y) px.bottom = Math.max(px.bottom, el.scrollHeight - el.clientHeight);
    const oneLine = cs.textOverflow === 'ellipsis' && /^(nowrap|pre)$/.test(cs.whiteSpace) && px.top <= 1 && px.bottom <= 1;
    if (oneLine && (px.left > 1 || px.right > 1)) {
      ellipsis = true;
      if (opt.allowEllipsis) { px.left = 0; px.right = 0; }
    }
    add(px, 'its own box');
  }
  const boxes = [el.getBoundingClientRect(), ...(own.x || own.y ? [] : contentBoxes(el))];
  const open = { x: true, y: true };
  for (let a = el === stop ? null : el.parentElement; a && a !== document.body && a !== document.documentElement && (open.x || open.y); a = a.parentElement) {
    const as = getComputedStyle(a);
    if (scrolls(as.overflowX)) open.x = false;
    if (scrolls(as.overflowY)) open.y = false;
    const axes = { x: open.x && hides(as.overflowX), y: open.y && hides(as.overflowY) };
    if (axes.x || axes.y) add(sideCuts(boxes, clientBox(a), axes), shortName(a));
    if (a === stop) break;
  }
  return { text: clipText(el), cuts, ellipsis, dateTime: el.tagName === 'INPUT' && /^(date|time|datetime-local|month|week)$/.test(el.type) };
};
const hitPoints = (raw) => {
  const el = effective(raw);
  const v = visibleRect(el);
  if (!v) return null;
  const i = Math.min(3, v.width / 4, v.height / 4);
  return [[v.x + v.width / 2, v.y + v.height / 2], [v.x + i, v.y + i], [v.x + v.width - i, v.y + i], [v.x + i, v.y + v.height - i], [v.x + v.width - i, v.y + v.height - i]];
};
const coveredBy = (raw, x, y) => {
  const el = effective(raw);
  const hit = document.elementFromPoint(x, y);
  if (!hit || hit === el || el.contains(hit) || hit.contains(el)) return null;
  return describe(hit);
};
const userScroller = (el) => {
  for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
    const cs = getComputedStyle(a);
    const x = /auto|scroll/.test(cs.overflowX) && a.scrollWidth > a.clientWidth, y = /auto|scroll/.test(cs.overflowY) && a.scrollHeight > a.clientHeight;
    if (x || y) { const b = a.getBoundingClientRect(); return { box: a, x, y, left: b.left, top: b.top }; }
  }
  // The page takes the root's overflow, or the body's when the root's is visible.
  const html = getComputedStyle(document.documentElement), page = document.scrollingElement;
  const cs = html.overflowX === 'visible' && html.overflowY === 'visible' ? getComputedStyle(document.body) : html;
  return { box: page, left: 0, top: 0,
    x: !/hidden|clip/.test(cs.overflowX) && page.scrollWidth > page.clientWidth, y: !/hidden|clip/.test(cs.overflowY) && page.scrollHeight > page.clientHeight };
};
const scrollToMiddle = (raw) => {
  const el = effective(raw), r = el.getBoundingClientRect(), s = userScroller(el);
  s.box.scrollBy({ behavior: 'instant',
    left: s.x ? r.left + r.width / 2 - (s.left + s.box.clientLeft + s.box.clientWidth / 2) : 0,
    top: s.y ? r.top + r.height / 2 - (s.top + s.box.clientTop + s.box.clientHeight / 2) : 0 });
};
let ctx2d;
const toRGBA = (css) => {
  ctx2d = ctx2d || Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  ctx2d.clearRect(0, 0, 1, 1);
  ctx2d.fillStyle = 'rgba(1, 2, 3, 0.5)';
  ctx2d.fillStyle = css;
  if (ctx2d.fillStyle === 'rgba(1, 2, 3, 0.5)' && !/^rgba\(1, 2, 3, 0\.5\)$/.test(css)) return null;
  ctx2d.fillRect(0, 0, 1, 1);
  const d = ctx2d.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2], d[3] / 255];
};
const over = (top, under) => { const a = top[3] + under[3] * (1 - top[3]); if (a === 0) return [0, 0, 0, 0]; return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a); };
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const textHost = (el) => {
  const own = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  if (own(el)) return el;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (own(n) && isVisible(n)) return n;
  return el;
};
const contrastOf = (raw) => {
  const el = textHost(effective(raw));
  const cs = getComputedStyle(el);
  const v = visibleRect(el);
  if (!v) return { error: 'not in the viewport' };
  const x = v.x + Math.min(v.width / 2, 4), y = v.y + v.height / 2;
  let opacity = 1;
  for (let a = el; a; a = a.parentElement) opacity *= Number(getComputedStyle(a).opacity);
  const fgRaw = toRGBA(cs.color);
  const layers = [];
  let indeterminate = false;
  for (const e of document.elementsFromPoint(x, y)) {
    const s = getComputedStyle(e);
    if (s.backgroundImage && s.backgroundImage !== 'none') indeterminate = true;
    const c = toRGBA(s.backgroundColor);
    if (!c || c[3] === 0) continue;
    c[3] *= Number(s.opacity);
    layers.push(c);
    if (c[3] >= 1) break;
  }
  let bg = [255, 255, 255, 1];
  for (const c of layers.reverse()) bg = over(c, bg);
  const fg = over([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * opacity], bg);
  const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
  const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400;
  const large = size >= 24 || (size >= 18.66 && weight >= 700);
  return { ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100, fg: hex(fg), bg: hex(bg), large, fontSize: size, text: norm(el.textContent).slice(0, 40), indeterminate };
};
const resolveCss = (prop, value) => {
  if (!/var\(/.test(value)) return value;
  const probe = document.createElement('div');
  probe.style.setProperty(prop, value);
  probe.style.position = 'absolute'; probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const out = getComputedStyle(probe).getPropertyValue(prop);
  probe.remove();
  return out;
};
const sameValue = (prop, a, b) => {
  if (/color/.test(prop)) { const x = toRGBA(a), y = toRGBA(b); return !!x && !!y && x.every((v, i) => Math.abs(v - y[i]) < (i === 3 ? 0.02 : 1.5)); }
  return norm(a) === norm(b);
};
const findAll = (root, loc) => {
  root = root || document;
  if (loc.css) return [...root.querySelectorAll(loc.css)];
  if (loc.testid) return [...root.querySelectorAll('[data-testid="' + CSS.escape(loc.testid) + '"]')];
  if (loc.label) return [...root.querySelectorAll('[aria-label]')].filter((e) => matches(loc.label, norm(e.getAttribute('aria-label'))));
  if (loc.placeholder) return [...root.querySelectorAll('[placeholder]')].filter((e) => matches(loc.placeholder, norm(e.getAttribute('placeholder'))));
  if (loc.text !== undefined) {
    const skip = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD', 'TITLE']);
    const hits = [...root.querySelectorAll('*')].filter((e) => !skip.has(e.tagName) && matches(loc.text, norm(e.textContent)));
    return hits.filter((e) => !hits.some((o) => o !== e && e.contains(o)));
  }
  return [];
};
`;

const pageFn = (body) => `function(arg) { ${LIB}\n return (${body}).call(this, arg); }`;

const NAMED_KEYS = {
  Enter: [13, 'Enter', '\r'], Escape: [27, 'Escape'], Tab: [9, 'Tab'], Backspace: [8, 'Backspace'], Delete: [46, 'Delete'],
  ArrowLeft: [37, 'ArrowLeft'], ArrowUp: [38, 'ArrowUp'], ArrowRight: [39, 'ArrowRight'], ArrowDown: [40, 'ArrowDown'],
  Home: [36, 'Home'], End: [35, 'End'], PageUp: [33, 'PageUp'], PageDown: [34, 'PageDown'], Space: [32, 'Space', ' '],
};
// Every printable ASCII character on a US keyboard: its key code, its Windows virtual key, and whether
// it needs Shift. A character's own char code is not its virtual key: "(" is 40, the Down arrow.
const US_KEYS = {};
const addKey = (code, vk, plain, shifted) => { US_KEYS[plain] = [code, vk, false]; if (shifted) US_KEYS[shifted] = [code, vk, true]; };
for (let i = 0; i < 26; i++) addKey(`Key${String.fromCharCode(65 + i)}`, 65 + i, String.fromCharCode(97 + i), String.fromCharCode(65 + i));
[...')!@#$%^&*('].forEach((shifted, d) => addKey(`Digit${d}`, 48 + d, String(d), shifted));
for (const [code, vk, plain, shifted] of [['Space', 32, ' '], ['Backquote', 192, '`', '~'], ['Minus', 189, '-', '_'], ['Equal', 187, '=', '+'],
  ['BracketLeft', 219, '[', '{'], ['BracketRight', 221, ']', '}'], ['Backslash', 220, '\\', '|'], ['Semicolon', 186, ';', ':'], ['Quote', 222, "'", '"'],
  ['Comma', 188, ',', '<'], ['Period', 190, '.', '>'], ['Slash', 191, '/', '?']]) addKey(code, vk, plain, shifted);
const MOD_BITS = { Alt: 1, Ctrl: 2, Control: 2, Meta: 4, Cmd: 4, Shift: 8 };

export function parseKey(combo) {
  const parts = combo === '+' ? ['+'] : combo.split(/\+(?!$)/);
  const keyName = parts.pop();
  let modifiers = 0;
  for (const p of parts) {
    const name = p === 'Mod' ? (process.platform === 'darwin' ? 'Meta' : 'Ctrl') : p;
    if (!(name in MOD_BITS)) throw new Error(`unknown modifier "${p}" in "${combo}"`);
    modifiers |= MOD_BITS[name];
  }
  if (NAMED_KEYS[keyName]) {
    const [vk, code, text] = NAMED_KEYS[keyName];
    return { key: keyName === 'Space' ? ' ' : keyName, code, vk, text: modifiers & 7 ? undefined : text, modifiers };
  }
  if ([...keyName].length !== 1) throw new Error(`unknown key "${keyName}" in "${combo}"`);
  const ch = /^[a-z]$/i.test(keyName) ? (modifiers & 8 ? keyName.toUpperCase() : keyName.toLowerCase()) : keyName;
  const [code, vk] = US_KEYS[ch] ?? ['', 0];
  return { key: ch, code, vk, text: modifiers & 7 ? undefined : ch, modifiers };
}

class Page {
  constructor(conn, sessionId, opts) {
    this.conn = conn; this.sessionId = sessionId; this.opts = opts;
    this.console = []; this.requests = new Map(); this.inflight = new Set(); this.routes = []; this.fetchOn = false;
    this.waiters = [];
    this.off = conn.on((m) => { if (m.sessionId === sessionId) this.onEvent(m.method, m.params); });
  }
  send(method, params) { return this.conn.send(method, params, this.sessionId); }
  waitEvent(method, timeout = 20000) {
    return new Promise((resolve) => {
      const w = { method, resolve };
      this.waiters.push(w);
      setTimeout(() => { this.waiters = this.waiters.filter((x) => x !== w); resolve(null); }, timeout);
    });
  }
  onEvent(method, p) {
    for (const w of this.waiters.filter((x) => x.method === method)) { this.waiters = this.waiters.filter((x) => x !== w); w.resolve(p); }
    if (method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'assert')) {
      this.console.push(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 400)}`);
    } else if (method === 'Runtime.exceptionThrown') {
      const d = p.exceptionDetails;
      this.console.push(`uncaught: ${(d.exception?.description ?? d.text).split('\n')[0].slice(0, 400)}`);
    } else if (method === 'Network.requestWillBeSent') {
      const prev = this.requests.get(p.requestId);
      this.requests.set(p.requestId, { url: p.request.url, method: p.request.method, type: p.type, ...(prev ? { redirectedFrom: prev.url } : {}) });
      if (p.type !== 'EventSource' && p.type !== 'WebSocket') this.inflight.add(p.requestId);
    } else if (method === 'Network.responseReceived') {
      const r = this.requests.get(p.requestId); if (r) r.status = p.response.status;
    } else if (method === 'Network.loadingFinished') {
      this.inflight.delete(p.requestId);
    } else if (method === 'Network.loadingFailed') {
      this.inflight.delete(p.requestId);
      const r = this.requests.get(p.requestId);
      if (r && !p.canceled) r.failed = p.errorText || p.blockedReason || 'failed';
    } else if (method === 'Fetch.requestPaused') {
      this.onPaused(p).catch(() => {});
    }
  }
  async onPaused(p) {
    const route = this.routes.find((r) => r.re.test(p.request.url) && (!r.method || r.method === p.request.method || p.request.method === 'OPTIONS'));
    if (!route) return this.send('Fetch.continueRequest', { requestId: p.requestId });
    const origin = p.request.headers.Origin ?? p.request.headers.origin ?? '*';
    const cors = [{ name: 'Access-Control-Allow-Origin', value: origin }, { name: 'Access-Control-Allow-Credentials', value: 'true' },
      { name: 'Access-Control-Allow-Methods', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }];
    if (p.request.method === 'OPTIONS') {
      if (route.fail || route.body !== undefined || route.json !== undefined || route.status) return this.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 204, responseHeaders: cors });
      return this.send('Fetch.continueRequest', { requestId: p.requestId });
    }
    if (route.delay) await sleep(route.delay);
    if (route.fail) return this.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionRefused' });
    if (route.status || route.body !== undefined || route.json !== undefined) {
      const body = route.json !== undefined ? JSON.stringify(route.json) : String(route.body ?? '');
      return this.send('Fetch.fulfillRequest', {
        requestId: p.requestId, responseCode: route.status ?? 200,
        responseHeaders: [{ name: 'Content-Type', value: route.json !== undefined ? 'application/json' : 'text/plain' }, ...cors],
        body: Buffer.from(body).toString('base64'),
      });
    }
    return this.send('Fetch.continueRequest', { requestId: p.requestId });
  }
  async addRoute(step) {
    this.routes.push({ ...step, re: pattern(step.route) });
    if (!this.fetchOn) { this.fetchOn = true; await this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }); }
  }
  async idle(quietMs = 400, maxMs = 10000) {
    const end = Date.now() + maxMs;
    let quietSince = this.inflight.size ? 0 : Date.now();
    while (Date.now() < end) {
      if (this.inflight.size) quietSince = 0; else if (!quietSince) quietSince = Date.now();
      if (quietSince && Date.now() - quietSince >= quietMs) return;
      await sleep(50);
    }
  }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] ?? r.exceptionDetails.text);
    return r.result.value;
  }
  async call(objectId, body, arg, byValue = true) {
    const r = await this.send('Runtime.callFunctionOn', { objectId, functionDeclaration: pageFn(body), arguments: [{ value: arg ?? null }], returnByValue: byValue, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] ?? r.exceptionDetails.text);
    return byValue ? r.result.value : r.result;
  }
  async documentObject() {
    const r = await this.send('Runtime.evaluate', { expression: 'document' });
    return r.result.objectId;
  }
  async findAll(loc) {
    let rootId = await this.documentObject();
    if (loc.within) {
      const parent = (await this.findVisible(loc.within))[0];
      if (!parent) return [];
      rootId = parent;
    }
    if (loc.role) {
      const { node } = await this.send('DOM.describeNode', { objectId: rootId });
      const roles = ROLE_ALIASES[loc.role] ?? [loc.role];
      const exact = typeof loc.name === 'string' && !isRegex(loc.name) ? loc.name : undefined;
      const re = isRegex(loc.name) ? fromForm(loc.name) : null;
      const seen = new Set();
      const ids = [];
      for (const role of roles) {
        const { nodes } = await this.send('Accessibility.queryAXTree', { backendNodeId: node.backendNodeId, role, ...(exact !== undefined ? { accessibleName: exact } : {}) });
        for (const n of nodes) {
          if (n.ignored || !n.backendDOMNodeId || seen.has(n.backendDOMNodeId)) continue;
          if (re && !re.test(String(n.name?.value ?? '').replace(/\s+/g, ' ').trim())) continue;
          if (loc.level && n.properties?.find((p) => p.name === 'level')?.value?.value !== loc.level) continue;
          seen.add(n.backendDOMNodeId);
          ids.push(n.backendDOMNodeId);
        }
      }
      const out = [];
      for (const backendNodeId of ids) {
        try { out.push((await this.send('DOM.resolveNode', { backendNodeId })).object.objectId); } catch {}
      }
      if (roles.length > 1 && out.length > 1) {
        const r = await this.send('Runtime.callFunctionOn', {
          objectId: rootId, returnByValue: true, arguments: out.map((objectId) => ({ objectId })),
          functionDeclaration: 'function(...els) { return els.map((e, i) => i).sort((a, b) => els[a].compareDocumentPosition(els[b]) & 2 ? 1 : -1); }',
        });
        return r.result.value.map((i) => out[i]);
      }
      return out;
    }
    const arr = await this.call(rootId, `function(loc) { return findAll(this === document ? document : this, loc); }`, stripWithin(loc), false);
    const { result } = await this.send('Runtime.getProperties', { objectId: arr.objectId, ownProperties: true });
    return result.filter((p) => /^\d+$/.test(p.name)).sort((a, b) => a.name - b.name).map((p) => p.value.objectId);
  }
  async findVisible(loc) {
    const all = await this.findAll(loc);
    const vis = [];
    for (const id of all) if (await this.call(id, 'function() { return isVisible(this); }')) vis.push(id);
    if (loc.nth !== undefined) return vis[loc.nth] ? [vis[loc.nth]] : [];
    return vis;
  }
  async waitVisible(loc, timeout) {
    const end = Date.now() + timeout;
    for (;;) {
      const v = await this.findVisible(loc);
      if (v.length || Date.now() > end) return v;
      await sleep(100);
    }
  }
  async mouse(type, x, y, extra = {}) { await this.send('Input.dispatchMouseEvent', { type, x, y, ...extra }); }
  async key(k) {
    const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: k.modifiers };
    await this.send('Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', ...base, ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}) });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  }
  async pointFor(id, { through = false } = {}) {
    await this.call(id, `function() { const el = effective(this); const r = el.getBoundingClientRect();
      if (r.top < 0 || r.left < 0 || r.bottom > vh() || r.right > vw()) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }`);
    const point = () => this.call(id, `function() { const pts = hitPoints(this); if (!pts) return { error: 'not in the viewport' };
      const [x, y] = pts[0]; const by = coveredBy(this, x, y); return by ? { error: 'covered by ' + by, x, y } : { x, y }; }`);
    const pt = await point();
    if (through || !pt.error || pt.x === undefined) return pt;
    await this.call(id, 'function() { scrollToMiddle(this); }');
    return point();
  }
  // A date or time field draws its value in Chrome's user-agent shadow tree, which page scripts
  // cannot read and which leaves scrollWidth equal to clientWidth. The fields sit inside a box
  // (pseudo -webkit-datetime-edit) that hides what does not fit, so compare their boxes to it.
  async dateTimeCuts(objectId) {
    const { node } = await this.send('DOM.describeNode', { objectId, depth: -1, pierce: true });
    const pseudo = (n) => { const a = n.attributes ?? []; const i = a.findIndex((v, k) => k % 2 === 0 && v === 'pseudo'); return i >= 0 ? a[i + 1] : ''; };
    const kids = (n) => [...(n.shadowRoots ?? []), ...(n.children ?? [])];
    const find = (n) => (pseudo(n) === '-webkit-datetime-edit' ? n : kids(n).map(find).find(Boolean) ?? null);
    const edit = find(node);
    if (!edit) return [];
    const rect = async (n) => {
      try {
        const q = (await this.send('DOM.getBoxModel', { backendNodeId: n.backendNodeId })).model.border;
        const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]];
        return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
      } catch { return null; }
    };
    const box = await rect(edit);
    if (!box) return [];
    const px = { left: 0, right: 0 };
    const walk = async (n) => {
      for (const c of kids(n).filter((k) => k.nodeType === 1)) {
        const r = await rect(c);
        if (r && r.right - r.left >= 1) { px.left = Math.max(px.left, box.left - r.left); px.right = Math.max(px.right, r.right - box.right); }
        await walk(c);
      }
    };
    await walk(edit);
    return Object.entries(px).filter(([, v]) => v > 1).map(([side, v]) => ({ by: 'its own box', side, px: Math.round(v * 10) / 10 }));
  }
}
const stripWithin = (loc) => { const { within, ...rest } = loc; void within; return rest; };

async function target(page, loc, timeout) {
  const found = await page.waitVisible(loc, timeout);
  if (!found.length) throw new Error(`no visible element for ${describeLocator(loc)}`);
  return found[0];
}

async function clickAt(page, loc, { button = 'left', count = 1, through = false }, timeout) {
  await clickId(page, await target(page, loc, timeout), loc, { button, count, through });
}

async function clickId(page, id, loc, { button = 'left', count = 1, through = false }) {
  const pt = await page.pointFor(id, { through });
  if (pt.error && !(through && pt.x !== undefined)) throw new Error(`cannot click ${describeLocator(loc)}: ${pt.error}`);
  await page.mouse('mouseMoved', pt.x, pt.y);
  for (let i = 1; i <= count; i++) {
    await page.mouse('mousePressed', pt.x, pt.y, { button, buttons: button === 'left' ? 1 : 2, clickCount: i });
    await page.mouse('mouseReleased', pt.x, pt.y, { button, buttons: 0, clickCount: i });
  }
}

async function clickEvery(page, loc) {
  for (let i = 0; ; i++) {
    const found = await page.findVisible(loc);
    if (!found.length) return;
    if (i === 20) throw new Error(`${describeLocator(loc)} still visible after 20 clicks`);
    await clickId(page, found[0], loc, {});
    await sleep(150);
  }
}

async function runAction(page, s, ctx) {
  const t = s.timeout ?? ctx.plan.timeout ?? 5000;
  if ('goto' in s) {
    const url = /^[a-z]+:/i.test(s.goto) ? s.goto : ctx.base + s.goto;
    const loaded = page.waitEvent('Page.loadEventFired', 30000);
    const r = await page.send('Page.navigate', { url });
    if (r.errorText) throw new Error(`navigation to ${url} failed: ${r.errorText}`);
    await loaded;
    await page.idle(400, s.after ?? 10000);
    await sleep(s.settle ?? ctx.plan.settle ?? 300);
    return;
  }
  if ('click' in s && s.all) await clickEvery(page, s.click);
  else if ('click' in s) await clickAt(page, s.click, { button: 'left', count: 1, through: s.through }, t);
  else if ('dblclick' in s) await clickAt(page, s.dblclick, { button: 'left', count: 2, through: s.through }, t);
  else if ('rightclick' in s) await clickAt(page, s.rightclick, { button: 'right', count: 1 }, t);
  else if ('hover' in s) {
    const pt = await page.pointFor(await target(page, s.hover, t));
    if (pt.error) throw new Error(`cannot hover ${describeLocator(s.hover)}: ${pt.error}`);
    await page.mouse('mouseMoved', pt.x, pt.y);
  } else if ('type' in s) {
    if (s.into) await clickAt(page, s.into, {}, t);
    if (s.clear) await page.evaluate(`(() => { const a = document.activeElement; if (a && a.select) a.select(); else document.execCommand('selectAll'); })()`);
    for (const ch of String(s.type)) {
      const k = US_KEYS[ch];
      if (ch === '\n') await page.key(parseKey('Enter'));
      else if (k) await page.key({ key: ch, code: k[0], vk: k[1], text: ch, modifiers: k[2] ? MOD_BITS.Shift : 0 });
      else await page.send('Input.insertText', { text: ch });
    }
  } else if ('press' in s) {
    const k = parseKey(s.press);
    for (let i = 0; i < (s.repeat ?? 1); i++) await page.key(k);
  } else if ('drag' in s) {
    const from = await page.pointFor(await target(page, s.drag, t));
    if (from.error) throw new Error(`cannot drag ${describeLocator(s.drag)}: ${from.error}`);
    let to;
    if (s.to && LOCATOR_KEYS.some((k) => k in s.to)) {
      const id = await target(page, s.to, t);
      to = await page.call(id, 'function() { const v = visibleRect(this); return v ? { x: v.x + v.width / 2, y: v.y + v.height / 2 } : { error: "not in the viewport" }; }');
      if (to.error) throw new Error(`cannot drop on ${describeLocator(s.to)}: ${to.error}`);
      if (s.offset) { to.x += s.offset.dx ?? 0; to.y += s.offset.dy ?? 0; }
    } else to = { x: from.x + (s.to?.dx ?? 0), y: from.y + (s.to?.dy ?? 0) };
    // A draggable="true" element starts a native HTML5 drag, which swallows the rest of the mouse
    // events. Chrome hands that drag back to us, and we finish it with drag events like a user would.
    const steps = s.steps ?? 12;
    let native = null;
    const off = page.conn.on((m) => { if (m.sessionId === page.sessionId && m.method === 'Input.dragIntercepted') native = m.params.data; });
    await page.send('Input.setInterceptDrags', { enabled: true });
    try {
      await page.mouse('mouseMoved', from.x, from.y);
      await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
      await sleep(s.hold ?? 120);
      let entered = false;
      for (let i = 1; i <= steps; i++) {
        const x = from.x + ((to.x - from.x) * i) / steps, y = from.y + ((to.y - from.y) * i) / steps;
        if (native) {
          await page.send('Input.dispatchDragEvent', { type: entered ? 'dragOver' : 'dragEnter', x, y, data: native });
          entered = true;
        } else await page.mouse('mouseMoved', x, y, { button: 'left', buttons: 1 });
        await sleep(16);
      }
      if (native) await page.send('Input.dispatchDragEvent', { type: 'drop', x: to.x, y: to.y, data: native });
      await page.mouse('mouseReleased', to.x, to.y, { button: 'left', buttons: 0, clickCount: 1 });
    } finally {
      off();
      await page.send('Input.setInterceptDrags', { enabled: false });
    }
  } else if ('scroll' in s) {
    let pt = { x: ctx.variant.width / 2, y: ctx.variant.height / 2 };
    if (s.scroll) {
      const id = await target(page, s.scroll, t);
      pt = await page.call(id, 'function() { const v = visibleRect(this); return v ? { x: v.x + v.width / 2, y: v.y + v.height / 2 } : null; }') ?? pt;
    }
    await page.mouse('mouseWheel', pt.x, pt.y, { deltaX: s.dx ?? 0, deltaY: s.dy ?? 0 });
    await sleep(300);
  } else if ('wait' in s) await sleep(s.wait);
  else if ('route' in s) await page.addRoute(s);
  else if ('screenshot' in s) await capture(page, ctx, `${ctx.caseId}--${s.screenshot}`);
  else throw new Error(`unknown step ${JSON.stringify(s)}`);
  await page.idle(200, s.after ?? 3000);
  await sleep(s.after ?? 150);
}

async function capture(page, ctx, name) {
  const shot = await page.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(ctx.shotsDir, `${name.replace(/[^\w@.-]+/g, '_')}.png`);
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  ctx.shots.push(path.relative(ctx.outDir, file));
}

const countOk = (n, s) => (s.count !== undefined ? n === s.count : n >= (s.min ?? 1)) && (s.max === undefined || n <= s.max);
const countWant = (s) => (s.count !== undefined ? `exactly ${s.count}` : `at least ${s.min ?? 1}${s.max !== undefined ? ` and at most ${s.max}` : ''}`);
function textOk(actual, s) {
  if (s.equals !== undefined) return actual === s.equals;
  if (s.contains !== undefined) return actual.includes(s.contains);
  if (s.notContains !== undefined) return !actual.includes(s.notContains);
  if (s.matches !== undefined) return pattern(s.matches).test(actual);
  return true;
}
const textWant = (s) => (s.equals !== undefined ? `equals ${JSON.stringify(s.equals)}` : s.contains !== undefined ? `contains ${JSON.stringify(s.contains)}`
  : s.notContains !== undefined ? `does not contain ${JSON.stringify(s.notContains)}` : `matches ${s.matches}`);

async function evaluateExpect(page, s, ctx) {
  const kind = s.expect;
  const targets = async () => {
    const v = await page.findVisible(s.target);
    return s.all ? v : v.slice(0, 1);
  };
  const none = { ok: false, detail: `no visible element for ${describeLocator(s.target)}` };
  switch (kind) {
    case 'visible': {
      const n = (await page.findVisible(s.target)).length;
      return { ok: countOk(n, s), detail: `${n} visible, want ${countWant(s)}`, measured: { count: n } };
    }
    case 'hidden': {
      const n = (await page.findVisible(s.target)).length;
      return { ok: n === 0, detail: n ? `${n} still visible` : 'not visible', measured: { count: n } };
    }
    case 'inViewport': {
      const ids = await targets(); if (!ids.length) return none;
      const infos = [];
      for (const id of ids) infos.push(await page.call(id, 'function() { return clipInfo(this); }'));
      const bad = infos.filter((i) => i.problems.length);
      return { ok: !bad.length, detail: bad.length ? bad.map((b) => b.problems.join('; ')).join(' | ') : `${ids.length} inside`, measured: infos.map((i) => i.rect) };
    }
    case 'notCovered': {
      const ids = await targets(); if (!ids.length) return none;
      const problems = [];
      for (const id of ids) {
        const r = await page.call(id, `function() { const pts = hitPoints(this); if (!pts) return ['not in the viewport'];
          return pts.map(([x, y]) => { const by = coveredBy(this, x, y); return by ? 'at ' + Math.round(x) + ',' + Math.round(y) + ' covered by ' + by : null; }).filter(Boolean); }`);
        problems.push(...r);
      }
      return { ok: !problems.length, detail: problems.length ? [...new Set(problems)].slice(0, 3).join('; ') : 'nothing on top' };
    }
    case 'notClipped': {
      const ids = await page.findVisible(s.target); if (!ids.length) return none;
      const opt = { allowEllipsis: s.allowEllipsis === true, boundary: s.boundary ?? null };
      const results = [];
      for (const id of ids) {
        const r = await page.call(id, 'function(o) { return clipCuts(this, o); }', opt);
        if (r.error) return { ok: false, detail: r.error };
        if (r.dateTime) r.cuts.push(...await page.dateTimeCuts(id));
        results.push(r);
      }
      const bad = results.filter((r) => r.cuts.length);
      const allowed = results.filter((r) => r.ellipsis && !r.cuts.length).length;
      const say = (r) => `${r.text} cut ${r.cuts.map((c) => `${c.px}px at the ${c.side} by ${c.by}`).join(', ')}${r.ellipsis && !opt.allowEllipsis ? ' (ends in an ellipsis; allowEllipsis is off)' : ''}`;
      return {
        ok: !bad.length, measured: results,
        detail: bad.length ? `${bad.length} of ${results.length} cut: ${bad.slice(0, 4).map(say).join('; ')}${bad.length > 4 ? `; and ${bad.length - 4} more` : ''}`
          : `${results.length} checked, none cut${allowed ? `, ${allowed} end in an allowed ellipsis` : ''}`,
      };
    }
    case 'contrast': {
      const ids = await targets(); if (!ids.length) return none;
      const results = [];
      for (const id of ids) results.push(await page.call(id, 'function() { return contrastOf(this); }'));
      const errs = results.filter((r) => r.error);
      if (errs.length) return { ok: false, detail: errs[0].error };
      const worst = results.reduce((a, b) => (b.ratio - (s.min ?? (b.large ? 3 : 4.5)) < a.ratio - (s.min ?? (a.large ? 3 : 4.5)) ? b : a));
      const min = s.min ?? (worst.large ? 3 : 4.5);
      return { ok: worst.ratio >= min, detail: `${worst.ratio}:1 (${worst.fg} on ${worst.bg}), want ${min}:1${worst.indeterminate ? ', background has an image or gradient' : ''}`, measured: results };
    }
    case 'text': {
      const ids = await targets(); if (!ids.length) return none;
      const texts = [];
      for (const id of ids) texts.push(await page.call(id, 'function() { return norm(this.textContent); }'));
      const bad = texts.filter((t) => !textOk(t, s));
      return { ok: !bad.length, detail: `${JSON.stringify(bad[0] ?? texts[0]).slice(0, 160)} ${bad.length ? 'fails' : 'meets'}: ${textWant(s)}`, measured: texts };
    }
    case 'url': {
      const url = await page.evaluate('location.pathname + location.search + location.hash');
      return { ok: textOk(url, s), detail: `${url} ${textWant(s)}`, measured: url };
    }
    case 'focusWithin': {
      const ids = await targets(); if (!ids.length) return none;
      const r = await page.call(ids[0], 'function() { const a = document.activeElement; return { inside: this.contains(a), active: describe(a) }; }');
      return { ok: r.inside, detail: `focus on ${r.active}` };
    }
    case 'js': {
      try {
        const v = await page.evaluate(s.expr);
        return { ok: !!v, detail: `${s.label ?? s.expr.slice(0, 80)} -> ${JSON.stringify(v)?.slice(0, 120)}`, measured: v };
      } catch (e) { return { ok: false, detail: `threw ${e.message}` }; }
    }
    case 'request': {
      const re = pattern(s.url);
      const hits = [...page.requests.values()].filter((r) => re.test(r.url) && (!s.method || r.method === s.method));
      return { ok: countOk(hits.length, s), detail: `${hits.length} ${s.method ?? ''} request(s) to ${s.url}, want ${countWant(s)}`, measured: hits.map((h) => `${h.method} ${h.url} ${h.status ?? h.failed ?? ''}`) };
    }
    case 'style': {
      const ids = await targets(); if (!ids.length) return none;
      const vals = [];
      for (const id of ids) {
        vals.push(await page.call(id, `function(s) { const el = effective(this); const v = getComputedStyle(el).getPropertyValue(s.prop);
          const want = s.equals ?? s.notEquals; const w = want === undefined ? undefined : resolveCss(s.prop, want);
          const same = w === undefined ? null : sameValue(s.prop, v, w);
          return { value: v, want: w, ok: s.equals !== undefined ? same : s.notEquals !== undefined ? !same : (rx(s.matches) || new RegExp(s.matches)).test(v) }; }`, { prop: s.prop, equals: s.equals, notEquals: s.notEquals, matches: s.matches }));
      }
      const bad = vals.filter((v) => !v.ok);
      const v = bad[0] ?? vals[0];
      return { ok: !bad.length, detail: `${s.prop} is ${v.value}${v.want !== undefined ? `, want ${s.notEquals !== undefined ? 'not ' : ''}${v.want}` : `, want ${s.matches}`}`, measured: vals };
    }
    case 'box': {
      const ids = await targets(); if (!ids.length) return none;
      const rects = [];
      for (const id of ids) rects.push(await page.call(id, 'function() { return rectOf(this); }'));
      const fails = rects.filter((r) => (s.minWidth !== undefined && r.width < s.minWidth) || (s.maxWidth !== undefined && r.width > s.maxWidth)
        || (s.minHeight !== undefined && r.height < s.minHeight) || (s.maxHeight !== undefined && r.height > s.maxHeight));
      const r = fails[0] ?? rects[0];
      const want = ['minWidth', 'maxWidth', 'minHeight', 'maxHeight'].filter((k) => s[k] !== undefined).map((k) => `${k} ${s[k]}`).join(', ');
      return { ok: !fails.length, detail: `${Math.round(r.width)}x${Math.round(r.height)}, want ${want}`, measured: rects };
    }
    default: throw new Error(`unknown expect "${kind}"`);
  }
}

async function runExpect(page, s, ctx) {
  const timeout = s.timeout ?? ctx.plan.expectTimeout ?? 3000;
  const end = Date.now() + timeout;
  let r;
  for (;;) {
    r = await evaluateExpect(page, s, ctx);
    if (r.ok || Date.now() > end) break;
    await sleep(150);
  }
  return r;
}

export function clockShiftMs(day, now = new Date()) {
  if (!day) return 0;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) throw new Error(`clock date must be YYYY-MM-DD, got ${day}`);
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
  return target.getTime() - now.getTime();
}

function clockShift(ms) {
  return `(() => { const off = ${ms}; const D = Date;
    function Shifted(...a) { if (!new.target) return new D(D.now() + off).toString(); return a.length ? new D(...a) : new D(D.now() + off); }
    Shifted.prototype = D.prototype; Shifted.now = () => D.now() + off; Shifted.parse = D.parse; Shifted.UTC = D.UTC;
    Object.defineProperty(Shifted, 'name', { value: 'Date' }); globalThis.Date = Shifted; })();`;
}

function storageSeed(local, session) {
  return `(() => { try { if (sessionStorage.getItem('__verify_seeded')) return; localStorage.clear(); sessionStorage.clear();
    const l = ${JSON.stringify(local)}, s = ${JSON.stringify(session)};
    for (const k in l) localStorage.setItem(k, l[k]); for (const k in s) sessionStorage.setItem(k, s[k]);
    sessionStorage.setItem('__verify_seeded', '1'); } catch (e) {} })();`;
}

async function runCase(browser, plan, c, opts) {
  const started = Date.now();
  const v = c.variant;
  const entry = { id: c.id, name: c.name, theme: v.theme, viewport: [v.width, v.height], items: c.items ?? [], status: 'pass', checks: [], screenshots: [] };
  const ctx = { plan, base: opts.base, variant: v, caseId: c.id, outDir: opts.outDir, shotsDir: opts.shotsDir, shots: entry.screenshots };
  const { conn } = browser;
  const { browserContextId } = await conn.send('Target.createBrowserContext', { disposeOnDetach: true });
  let page;
  try {
    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
    page = new Page(conn, sessionId, opts);
    for (const d of ['Page', 'Runtime', 'Network', 'DOM', 'Accessibility']) await page.send(`${d}.enable`);
    await page.send('Emulation.setDeviceMetricsOverride', { width: v.width, height: v.height, deviceScaleFactor: 1, mobile: false });
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.send('Emulation.setLocaleOverride', { locale: plan.locale ?? 'en-US' });
    if (plan.reducedMotion) await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const local = { ...(plan.storage ?? {}), ...(plan.themeKey ? { [plan.themeKey]: v.theme } : {}), ...(c.storage ?? {}), ...opts.storage };
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: storageSeed(local, c.session ?? {}) });
    const shift = clockShiftMs(opts.clockDate);
    if (shift) await page.send('Page.addScriptToEvaluateOnNewDocument', { source: clockShift(shift) });
    for (const r of c.routes ?? []) await page.addRoute(r);

    const steps = [...(c.path !== undefined && c.path !== null ? [{ goto: c.path }] : []), ...(c.steps ?? [])];
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (!stepApplies(s, v)) continue;
      if (s.expect) {
        const r = await runExpect(page, s, ctx);
        entry.checks.push({ step: i, kind: s.expect, target: s.target ? describeLocator(s.target) : s.expect === 'request' ? s.url : '', status: r.ok ? 'pass' : 'fail', detail: r.detail, ids: s.ids ?? [], ...(s.label ? { label: s.label } : {}), ...(r.measured !== undefined ? { measured: r.measured } : {}) });
        if (!r.ok && s.stop) {
          entry.uncheckedIds = [...new Set(steps.slice(i + 1).filter((x) => x.expect && stepApplies(x, v)).flatMap((x) => x.ids ?? []))];
          break;
        }
      } else {
        try { await runAction(page, s, ctx); }
        catch (e) {
          entry.status = 'error';
          entry.error = `step ${i} ${stepKind(s)}${s.label ? ` (${s.label})` : ''}: ${e.message}`;
          entry.uncheckedIds = [...new Set(steps.slice(i + 1).filter((x) => x.expect && stepApplies(x, v)).flatMap((x) => x.ids ?? []))];
          break;
        }
      }
    }
    await capture(page, ctx, c.id).catch(() => {});
    entry.finalUrl = await page.evaluate('location.pathname + location.search + location.hash').catch(() => null);

    const allowC = [...(plan.allow?.console ?? []), ...(c.allow?.console ?? [])].map(pattern);
    const routed = page.routes.map((r) => r.re);
    const allowR = [...(plan.allow?.requests ?? []), ...(c.allow?.requests ?? [])].map(pattern);
    const consoleBad = [...new Set(page.console)].filter((m) => !allowC.some((re) => re.test(m)));
    const reqBad = [...page.requests.values()]
      .filter((r) => (r.status >= 400 || r.failed) && !routed.some((re) => re.test(r.url)))
      .map((r) => `${r.method} ${r.url} -> ${r.failed ?? r.status}`)
      .filter((t) => !allowR.some((re) => re.test(t)));
    entry.checks.push({ step: 'end', kind: 'console', target: 'page', status: consoleBad.length ? 'fail' : 'pass', detail: consoleBad.length ? consoleBad.slice(0, 3).join(' | ') : 'no errors', ids: [], measured: consoleBad });
    entry.checks.push({ step: 'end', kind: 'network', target: 'page', status: reqBad.length ? 'fail' : 'pass', detail: reqBad.length ? [...new Set(reqBad)].slice(0, 3).join(' | ') : 'no failed requests', ids: [], measured: [...new Set(reqBad)] });
  } catch (e) {
    entry.status = 'error';
    entry.error = entry.error ?? e.message;
  } finally {
    page?.off();
    await conn.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
  }
  if (entry.status === 'pass' && entry.checks.some((k) => k.status === 'fail')) entry.status = 'fail';
  entry.durationMs = Date.now() - started;
  return entry;
}

export function formatCase(e) {
  const passed = e.checks.filter((k) => k.status === 'pass').length;
  const head = `${e.status.toUpperCase().padEnd(5)} ${e.id}  ${passed}/${e.checks.length}`;
  const lines = [head];
  if (e.error) lines.push(`      error: ${e.error}`);
  for (const k of e.checks.filter((x) => x.status === 'fail')) lines.push(`      ${k.kind} ${k.target}: ${k.detail}${k.ids.length ? ` [${k.ids.join(' ')}]` : ''}`);
  return lines.join('\n');
}

export async function runPlans(plans, { outDir, base, chromePath, headless = true, only, variants, profileDir, clockDate, storage = {}, log = (s) => console.log(s) }) {
  const shotsDir = path.join(outDir, 'shots');
  mkdirSync(shotsDir, { recursive: true });
  const browser = await launchChrome({ chromePath, headless, profileDir: profileDir ?? path.join(os.tmpdir(), `verify-chrome-${process.pid}-${Date.now()}`) });
  const report = { startedAt: new Date().toISOString(), base, clockDate: clockDate ?? null, storage, chrome: browser.version, node: process.version, platform: process.platform, plans: [], cases: [] };
  try {
    for (const { file, plan } of plans) {
      report.plans.push(file);
      const caseBase = base ?? plan.base;
      for (const c of expandPlan(plan, { only, variants })) {
        const e = await runCase(browser, plan, c, { base: caseBase, outDir, shotsDir, clockDate, storage });
        e.plan = path.basename(file);
        report.cases.push(e);
        log(formatCase(e));
      }
    }
  } finally {
    await browser.close();
  }
  const checks = report.cases.flatMap((c) => c.checks);
  report.finishedAt = new Date().toISOString();
  report.summary = {
    cases: report.cases.length,
    passed: report.cases.filter((c) => c.status === 'pass').length,
    failed: report.cases.filter((c) => c.status === 'fail').length,
    errors: report.cases.filter((c) => c.status === 'error').length,
    checks: checks.length,
    checksFailed: checks.filter((k) => k.status === 'fail').length,
    failingIds: [...new Set(checks.filter((k) => k.status === 'fail').flatMap((k) => k.ids))].sort(),
    uncheckedIds: [...new Set(report.cases.flatMap((c) => c.uncheckedIds ?? []))].sort(),
  };
  report.result = report.summary.passed === report.summary.cases ? 'PASS' : 'FAIL';
  const s = report.summary;
  const line = `RESULT: ${report.result}  cases ${s.passed}/${s.cases} passed (${s.failed} failed, ${s.errors} errors)  checks ${s.checks - s.checksFailed}/${s.checks} passed`;
  writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  const idLines = [`extra storage: ${Object.entries(storage).map(([k, v]) => `${k}=${v}`).join(',') || 'none'}`, `failing ids: ${s.failingIds.join(' ') || 'none'}`, `unchecked ids (their case stopped early): ${s.uncheckedIds.join(' ') || 'none'}`];
  writeFileSync(path.join(outDir, 'summary.txt'), [...report.cases.map(formatCase), '', ...idLines, line, ''].join('\n'));
  for (const l of idLines) if (!l.endsWith('none')) log(l);
  log(line);
  log(`report: ${path.join(outDir, 'report.json')}`);
  return report;
}
