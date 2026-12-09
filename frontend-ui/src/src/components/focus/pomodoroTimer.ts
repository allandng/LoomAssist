/**
 * The pomodoro timer, kept outside React so it keeps running when the Focus
 * page unmounts.
 *
 * The state lives in localStorage. A running phase stores the moment it ends,
 * so the time left is always read from the clock. One timeout completes the
 * phase whichever page is on screen: it records the session, notifies, moves
 * to the next phase and tells the tray.
 */
import { useSyncExternalStore } from 'react';
import { recordPomodoroSession } from '../../api';
import { getActiveTaskId, getActiveTaskNote, recordLocalSession } from './focusStore';

export type TimerMode = 'work' | 'short-break' | 'long-break';
type TrayState = 'idle' | 'running' | 'break' | 'paused';

export interface PomodoroSettings {
  work: number;        // minutes
  shortBreak: number;
  longBreak: number;
  rounds: number;
  sound: boolean;
  desktopNotif: boolean;
}

export interface TimerState {
  mode: TimerMode;
  /** 1-based round within a cycle of `settings.rounds` focus sessions. */
  round: number;
  /** Length of the current phase, seconds. */
  length: number;
  /** Seconds left while paused or idle. */
  remaining: number;
  /** Epoch ms the running phase ends at; null while paused or idle. */
  endsAt: number | null;
}

const SETTINGS_KEY = 'loom:focus:pomodoro';
const TIMER_KEY = 'loom:focus:timer';
const MODES: TimerMode[] = ['work', 'short-break', 'long-break'];
const DEFAULT_SETTINGS: PomodoroSettings = {
  work: 25, shortBreak: 5, longBreak: 15, rounds: 4, sound: false, desktopNotif: true,
};

export const MODE_SETTING: Record<TimerMode, 'work' | 'shortBreak' | 'longBreak'> = {
  work: 'work', 'short-break': 'shortBreak', 'long-break': 'longBreak',
};

export function readPomodoroSettings(): PomodoroSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<PomodoroSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function savePomodoroSettings(s: PomodoroSettings): void {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

function idle(mode: TimerMode, round: number, s: PomodoroSettings): TimerState {
  const length = s[MODE_SETTING[mode]] * 60;
  return { mode, round, length, remaining: length, endsAt: null };
}

function parse(raw: string | null): TimerState {
  try {
    const v = raw ? (JSON.parse(raw) as TimerState) : null;
    if (
      v && MODES.includes(v.mode) && Number.isInteger(v.round) && v.round >= 1
      && v.length > 0 && v.remaining >= 0 && (v.endsAt === null || Number.isFinite(v.endsAt))
    ) return v;
  } catch { /* fall through to a fresh timer */ }
  return idle('work', 1, readPomodoroSettings());
}

/* ── Store ───────────────────────────────────────────────────────────────── */

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: TimerState;

export function getTimer(): TimerState {
  let raw: string | null = null;
  try { raw = localStorage.getItem(TIMER_KEY); } catch { /* storage unavailable */ }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

function setTimer(next: TimerState): void {
  try { localStorage.setItem(TIMER_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  listeners.forEach(l => l());
  schedule();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function useTimer(): TimerState {
  return useSyncExternalStore(subscribe, getTimer, getTimer);
}

export function secondsLeft(t: TimerState, now: number = Date.now()): number {
  return t.endsAt == null ? t.remaining : Math.max(0, Math.ceil((t.endsAt - now) / 1000));
}

/* ── Actions ─────────────────────────────────────────────────────────────── */

export function toggleTimer(): void {
  const t = getTimer();
  if (t.endsAt != null) {
    setTimer({ ...t, remaining: secondsLeft(t), endsAt: null });
    emitTray('paused');
  } else {
    setTimer({ ...t, endsAt: Date.now() + t.remaining * 1000 });
    emitTray(t.mode === 'work' ? 'running' : 'break');
  }
}

/** Back to the start of the current phase, with lengths from `s`. */
export function resetTimer(s: PomodoroSettings): void {
  const t = getTimer();
  setTimer(idle(t.mode, t.round, s));
  emitTray('idle');
}

export function switchTimerMode(mode: TimerMode, s: PomodoroSettings): void {
  setTimer(idle(mode, getTimer().round, s));
  emitTray('idle');
}

/* ── Phase end ───────────────────────────────────────────────────────────── */

let timeout: ReturnType<typeof setTimeout> | undefined;

function schedule(): void {
  clearTimeout(timeout);
  const { endsAt } = getTimer();
  timeout = endsAt == null ? undefined : setTimeout(finishPhase, Math.max(0, endsAt - Date.now()));
}

/** Reads the stored state, so a stale or doubled timeout does nothing. */
function finishPhase(): void {
  const t = getTimer();
  if (t.endsAt == null) return;
  if (t.endsAt > Date.now()) { schedule(); return; }
  const s = readPomodoroSettings();
  if (t.mode === 'work') {
    recordWorkSession(t, t.endsAt);
    notifyEnd(s, 'Focus session complete', 'Time for a break.');
    setTimer(t.round >= s.rounds ? idle('long-break', 1, s) : idle('short-break', t.round + 1, s));
  } else {
    notifyEnd(s, 'Break over', 'Ready for the next round?');
    setTimer(idle('work', t.round, s));
  }
  emitTray('idle');
}

function recordWorkSession(t: TimerState, endedAt: number): void {
  const completedAt = new Date(endedAt).toISOString();
  const minutes = Math.round(t.length / 60);
  const taskId = getActiveTaskId();
  const note = taskId == null ? null : getActiveTaskNote();
  // Backend (energy map) and local ledger (Home tile, today's list). Never block on the backend.
  recordPomodoroSession({
    completed_at: completedAt, duration_minutes: minutes, mode: 'work',
    task_id: taskId, task_note: note, round_num: t.round,
  }).catch(() => { /* offline: the local ledger still has it */ });
  recordLocalSession({ completed_at: completedAt, duration_minutes: minutes, task: note });
}

function notifyEnd(s: PomodoroSettings, title: string, body: string): void {
  if (s.desktopNotif) {
    try {
      if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
    } catch { /* notifications unavailable */ }
  }
  if (s.sound) chime();
}

function chime(): void {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.06;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
    osc.onended = () => { void ctx.close(); };
  } catch {
    /* no audio available */
  }
}

/**
 * Tell the tray menu (src-tauri/src/lib.rs listens for `pomodoro-state-change`).
 * Outside Tauri the import or the emit rejects and is ignored.
 */
function emitTray(state: TrayState): void {
  import('@tauri-apps/api/event')
    .then(m => m.emit('pomodoro-state-change', { state }))
    .catch(() => { /* not running inside Tauri */ });
}

// A phase that was running when the app last closed or reloaded ends on time.
schedule();
