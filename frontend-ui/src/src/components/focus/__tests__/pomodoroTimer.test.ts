import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { PomodoroSessionInput } from '../../../api';
import type { PomodoroSettings, TimerState } from '../pomodoroTimer';
import { ACTIVE_TASK_KEY, ACTIVE_TASK_NOTE_KEY, sessionsBetween, setActiveTaskId } from '../focusStore';

const spies = vi.hoisted(() => ({
  record: vi.fn<(s: PomodoroSessionInput) => Promise<unknown>>(() => Promise.resolve({})),
  emit: vi.fn<(event: string, payload: { state: string }) => Promise<void>>(() => Promise.resolve()),
}));
vi.mock('../../../api', () => ({ recordPomodoroSession: spies.record }));
vi.mock('@tauri-apps/api/event', () => ({ emit: spies.emit }));

type TimerModule = typeof import('../pomodoroTimer');

/** A fresh copy of the module, so each test starts from a clean store and its own load-time check. */
async function loadTimer(): Promise<TimerModule> {
  vi.resetModules();
  return import('../pomodoroTimer');
}

const DEFAULTS: PomodoroSettings = {
  work: 25, shortBreak: 5, longBreak: 15, rounds: 4, sound: false, desktopNotif: true,
};
const START = new Date(2026, 11, 9, 9, 0, 0);
const MIN = 60_000;

function storeTimer(state: unknown): void {
  localStorage.setItem('loom:focus:timer', JSON.stringify(state));
}

/**
 * Lets the tray's dynamic import resolve, and runs jsdom's zero-delay storage-event timers.
 * Tests settle after every action that tells the tray: when two of those imports are in flight
 * at once, Vitest hands the later ones the real module instead of the mock.
 */
async function settleTray(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(0);
}

/** Tray states emitted so far. */
async function trayStates(): Promise<string[]> {
  await settleTray();
  for (const [event] of spies.emit.mock.calls) expect(event).toBe('pomodoro-state-change');
  return spies.emit.mock.calls.map(([, payload]) => payload.state);
}

const notifications: Array<{ title: string; options?: NotificationOptions }> = [];
class FakeNotification {
  static permission: NotificationPermission = 'granted';
  constructor(title: string, options?: NotificationOptions) {
    notifications.push({ title, options });
  }
}

interface FakeAudio {
  contexts: number;
  oscillator?: {
    type: string; frequency: { value: number }; started: boolean; stopAt?: number;
    onended: (() => void) | null;
  };
  gain?: { gain: { value: number } };
  links: Array<[string, string]>;
  closed: boolean;
}

function stubAudio(): FakeAudio {
  const audio: FakeAudio = { contexts: 0, links: [], closed: false };
  class FakeAudioContext {
    currentTime = 12;
    destination = { id: 'destination' };
    constructor() { audio.contexts += 1; }
    createOscillator() {
      const osc = {
        type: '', frequency: { value: 0 }, started: false, stopAt: undefined as number | undefined,
        onended: null as (() => void) | null,
        connect: (node: { id: string }) => { audio.links.push(['oscillator', node.id]); return node; },
        start: () => { osc.started = true; },
        stop: (at: number) => { osc.stopAt = at; },
      };
      audio.oscillator = osc;
      return osc;
    }
    createGain() {
      const gain = {
        id: 'gain', gain: { value: 0 },
        connect: (node: { id: string }) => { audio.links.push(['gain', node.id]); return node; },
      };
      audio.gain = gain;
      return gain;
    }
    close() { audio.closed = true; return Promise.resolve(); }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return audio;
}

let timer: TimerModule;

beforeEach(async () => {
  localStorage.clear();
  notifications.length = 0;
  FakeNotification.permission = 'granted';
  vi.stubGlobal('Notification', FakeNotification);
  vi.useFakeTimers();
  vi.setSystemTime(START);
  timer = await loadTimer();
});

afterEach(async () => {
  await settleTray();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  spies.record.mockClear();
  spies.emit.mockClear();
  localStorage.clear();
});

describe('pomodoro settings', () => {
  it('reads the defaults when nothing is saved', () => {
    expect(timer.readPomodoroSettings()).toEqual(DEFAULTS);
  });

  it('reads settings saved under loom:focus:pomodoro and fills missing fields from the defaults', () => {
    localStorage.setItem('loom:focus:pomodoro', JSON.stringify({ work: 50, sound: true }));
    expect(timer.readPomodoroSettings()).toEqual({ ...DEFAULTS, work: 50, sound: true });
  });

  it('falls back to the defaults when the saved settings are not JSON', () => {
    localStorage.setItem('loom:focus:pomodoro', '{oops');
    expect(timer.readPomodoroSettings()).toEqual(DEFAULTS);
  });

  it('saves settings under loom:focus:pomodoro so the next read returns them', () => {
    const custom: PomodoroSettings = {
      work: 40, shortBreak: 10, longBreak: 20, rounds: 3, sound: true, desktopNotif: false,
    };
    timer.savePomodoroSettings(custom);
    expect(JSON.parse(localStorage.getItem('loom:focus:pomodoro') ?? 'null')).toEqual(custom);
    expect(timer.readPomodoroSettings()).toEqual(custom);
  });

  it('maps each timer mode to its settings field', () => {
    expect(timer.MODE_SETTING).toEqual({ work: 'work', 'short-break': 'shortBreak', 'long-break': 'longBreak' });
  });
});

describe('stored timer state', () => {
  const valid: TimerState = { mode: 'long-break', round: 2, length: 900, remaining: 300, endsAt: null };

  it.each<[string, TimerState]>([
    ['a long break', valid],
    ['a short break', { ...valid, mode: 'short-break' }],
    ['round 1', { ...valid, mode: 'work', round: 1 }],
    ['a one-second phase', { ...valid, length: 1, remaining: 1 }],
    ['no time remaining', { ...valid, remaining: 0 }],
    ['a running phase', { ...valid, endsAt: START.getTime() + 5 * MIN }],
  ])('restores %s from loom:focus:timer', (_label, state) => {
    storeTimer(state);
    expect(timer.getTimer()).toEqual(state);
  });

  const fresh: TimerState = { mode: 'work', round: 1, length: 1500, remaining: 1500, endsAt: null };

  it.each<[string, unknown]>([
    ['an unknown mode', { ...valid, mode: 'focus' }],
    ['round 0', { ...valid, round: 0 }],
    ['a fractional round', { ...valid, round: 1.5 }],
    ['a zero-length phase', { ...valid, length: 0 }],
    ['negative time remaining', { ...valid, remaining: -1 }],
    ['an end time that is not a number', { ...valid, endsAt: 'soon' }],
    ['a missing end time', { mode: 'work', round: 2, length: 900, remaining: 300 }],
    ['null', null],
  ])('starts a fresh focus timer when the stored state has %s', (_label, state) => {
    storeTimer(state);
    expect(timer.getTimer()).toEqual(fresh);
  });

  it('starts a fresh focus timer when the stored state is not JSON', () => {
    localStorage.setItem('loom:focus:timer', '{');
    expect(timer.getTimer()).toEqual(fresh);
  });

  it('sizes the fresh timer from the saved focus length', () => {
    timer.savePomodoroSettings({ ...DEFAULTS, work: 50 });
    storeTimer({ ...valid, round: 0 });
    expect(timer.getTimer()).toEqual({ ...fresh, length: 3000, remaining: 3000 });
  });
});

describe('timer actions', () => {
  it('starts a focus phase that ends after the time left, and tells the tray it is running', async () => {
    timer.toggleTimer();
    expect(timer.getTimer()).toEqual({
      mode: 'work', round: 1, length: 1500, remaining: 1500, endsAt: START.getTime() + 25 * MIN,
    });
    expect(await trayStates()).toEqual(['running']);
  });

  it('pauses with the time left and tells the tray it is paused', async () => {
    timer.toggleTimer();
    await settleTray();
    vi.advanceTimersByTime(90_000);
    timer.toggleTimer();
    expect(timer.getTimer()).toEqual({ mode: 'work', round: 1, length: 1500, remaining: 1410, endsAt: null });
    expect(await trayStates()).toEqual(['running', 'paused']);
  });

  it('leaves nothing scheduled while paused', async () => {
    timer.toggleTimer();
    vi.advanceTimersByTime(MIN);
    timer.toggleTimer();
    await settleTray();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('schedules nothing at load for a timer that was paused when the app closed', async () => {
    storeTimer({ mode: 'work', round: 1, length: 1500, remaining: 600, endsAt: null });
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    timer = await loadTimer();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('tells the tray a break is running when a break starts', async () => {
    timer.switchTimerMode('short-break', DEFAULTS);
    await settleTray();
    timer.toggleTimer();
    expect(await trayStates()).toEqual(['idle', 'break']);
  });

  it('switches mode at the start of that phase and keeps the round', async () => {
    storeTimer({ mode: 'work', round: 3, length: 1500, remaining: 700, endsAt: null });
    timer.switchTimerMode('long-break', { ...DEFAULTS, longBreak: 20 });
    expect(timer.getTimer()).toEqual({ mode: 'long-break', round: 3, length: 1200, remaining: 1200, endsAt: null });
    expect(await trayStates()).toEqual(['idle']);
  });

  it('resets a running phase to its start with the new length and stops it', async () => {
    storeTimer({ mode: 'short-break', round: 2, length: 300, remaining: 300, endsAt: null });
    timer.toggleTimer();
    await settleTray();
    vi.advanceTimersByTime(MIN);
    timer.resetTimer({ ...DEFAULTS, shortBreak: 8 });
    expect(timer.getTimer()).toEqual({ mode: 'short-break', round: 2, length: 480, remaining: 480, endsAt: null });
    expect(await trayStates()).toEqual(['break', 'idle']);

    vi.advanceTimersByTime(30 * MIN);
    expect(timer.getTimer().mode).toBe('short-break');
  });
});

describe('phase end', () => {
  it('records a finished focus session for the active task and moves to a short break', async () => {
    setActiveTaskId(7, 'Write the report');
    timer.toggleTimer();
    await settleTray();
    vi.advanceTimersByTime(25 * MIN);

    const completedAt = new Date(2026, 11, 9, 9, 25, 0).toISOString();
    expect(spies.record).toHaveBeenCalledTimes(1);
    expect(spies.record).toHaveBeenCalledWith({
      completed_at: completedAt, duration_minutes: 25, mode: 'work',
      task_id: 7, task_note: 'Write the report', round_num: 1,
    });
    expect(sessionsBetween(new Date(2026, 11, 9), new Date(2026, 11, 10))).toEqual([
      { completed_at: completedAt, duration_minutes: 25, task: 'Write the report' },
    ]);
    expect(timer.getTimer()).toEqual({ mode: 'short-break', round: 2, length: 300, remaining: 300, endsAt: null });
    expect(notifications).toEqual([{ title: 'Focus session complete', options: { body: 'Time for a break.' } }]);
    expect(await trayStates()).toEqual(['running', 'idle']);
  });

  it('records no task title when no task is active, even if a stale title is stored', () => {
    localStorage.setItem(ACTIVE_TASK_KEY, JSON.stringify('not-an-id'));
    localStorage.setItem(ACTIVE_TASK_NOTE_KEY, JSON.stringify('Old task'));
    timer.toggleTimer();
    vi.advanceTimersByTime(25 * MIN);

    expect(spies.record).toHaveBeenCalledWith(expect.objectContaining({ task_id: null, task_note: null }));
    expect(sessionsBetween(new Date(2026, 11, 9), new Date(2026, 11, 10))).toEqual([
      { completed_at: new Date(2026, 11, 9, 9, 25, 0).toISOString(), duration_minutes: 25, task: null },
    ]);
  });

  it('moves to a long break and back to round 1 after the last focus round of a cycle', () => {
    storeTimer({ mode: 'work', round: 4, length: 1500, remaining: 60, endsAt: null });
    timer.toggleTimer();
    vi.advanceTimersByTime(MIN);
    expect(timer.getTimer()).toEqual({ mode: 'long-break', round: 1, length: 900, remaining: 900, endsAt: null });
  });

  it('moves to a short break and the next round before the last focus round', () => {
    storeTimer({ mode: 'work', round: 3, length: 1500, remaining: 60, endsAt: null });
    timer.toggleTimer();
    vi.advanceTimersByTime(MIN);
    expect(timer.getTimer()).toEqual({ mode: 'short-break', round: 4, length: 300, remaining: 300, endsAt: null });
  });

  it('starts the next focus round without recording a session when a break ends', async () => {
    storeTimer({ mode: 'short-break', round: 2, length: 300, remaining: 60, endsAt: null });
    timer.toggleTimer();
    await settleTray();
    vi.advanceTimersByTime(MIN);

    expect(spies.record).not.toHaveBeenCalled();
    expect(sessionsBetween(new Date(2026, 11, 9), new Date(2026, 11, 10))).toEqual([]);
    expect(timer.getTimer()).toEqual({ mode: 'work', round: 2, length: 1500, remaining: 1500, endsAt: null });
    expect(notifications).toEqual([{ title: 'Break over', options: { body: 'Ready for the next round?' } }]);
    expect(await trayStates()).toEqual(['break', 'idle']);
  });

  it('does not complete a phase that another window paused before the old deadline', () => {
    timer.toggleTimer();
    vi.advanceTimersByTime(5 * MIN);
    storeTimer({ mode: 'work', round: 1, length: 1500, remaining: 1200, endsAt: null });
    vi.advanceTimersByTime(25 * MIN);

    expect(spies.record).not.toHaveBeenCalled();
    expect(timer.getTimer()).toEqual({ mode: 'work', round: 1, length: 1500, remaining: 1200, endsAt: null });
  });

  it('completes a phase that another window extended at the new deadline, not the old one', () => {
    timer.toggleTimer();
    vi.advanceTimersByTime(MIN);
    const newEnd = START.getTime() + 30 * MIN;
    storeTimer({ mode: 'work', round: 1, length: 1500, remaining: 1500, endsAt: newEnd });

    vi.advanceTimersByTime(24 * MIN);
    expect(spies.record).not.toHaveBeenCalled();
    expect(timer.getTimer().endsAt).toBe(newEnd);

    vi.advanceTimersByTime(5 * MIN);
    expect(spies.record).toHaveBeenCalledTimes(1);
    expect(spies.record).toHaveBeenCalledWith(expect.objectContaining({ completed_at: new Date(newEnd).toISOString() }));
  });

  it('completes on time a phase that was running when the app last closed', async () => {
    storeTimer({ mode: 'work', round: 1, length: 1500, remaining: 1500, endsAt: START.getTime() + MIN });
    timer = await loadTimer();
    vi.advanceTimersByTime(MIN);
    expect(spies.record).toHaveBeenCalledTimes(1);
    expect(timer.getTimer().mode).toBe('short-break');
  });
});

describe('phase-end alerts', () => {
  function finishFocusPhase(): void {
    storeTimer({ mode: 'work', round: 1, length: 1500, remaining: 60, endsAt: null });
    timer.toggleTimer();
    vi.advanceTimersByTime(MIN);
  }

  it('shows no desktop notification when desktop notifications are off', () => {
    timer.savePomodoroSettings({ ...DEFAULTS, desktopNotif: false });
    finishFocusPhase();
    expect(notifications).toEqual([]);
  });

  it('shows no desktop notification when the permission is not granted', () => {
    FakeNotification.permission = 'denied';
    finishFocusPhase();
    expect(notifications).toEqual([]);
  });

  it('plays a short 880 Hz chime when sound is on', () => {
    const audio = stubAudio();
    timer.savePomodoroSettings({ ...DEFAULTS, sound: true });
    finishFocusPhase();

    expect(audio.contexts).toBe(1);
    expect(audio.oscillator?.type).toBe('sine');
    expect(audio.oscillator?.frequency.value).toBe(880);
    expect(audio.gain?.gain.value).toBe(0.06);
    expect(audio.links).toEqual([['oscillator', 'gain'], ['gain', 'destination']]);
    expect(audio.oscillator?.started).toBe(true);
    expect(audio.oscillator?.stopAt).toBeCloseTo(12.3);
    expect(audio.closed).toBe(false);
    audio.oscillator?.onended?.();
    expect(audio.closed).toBe(true);
  });

  it('plays no chime when sound is off', () => {
    const audio = stubAudio();
    finishFocusPhase();
    expect(audio.contexts).toBe(0);
  });
});
