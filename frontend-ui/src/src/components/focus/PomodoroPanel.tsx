import { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from 'react';
import styles from './PomodoroPanel.module.css';
import type { Task, Calendar, Event } from '../../types';
import { Button, IconButton, Segmented, Switch, ProgressRing, Section, TLDot, Icon, Icons } from '../ui';
import { useShortcuts } from '../../hooks/useShortcuts';
import { useIsVisibleRef } from '../../hooks/usePageVisibility';
import { sessionsBetween, useFocusVersion } from './focusStore';
import {
  MODE_SETTING, readPomodoroSettings, savePomodoroSettings, resetTimer, secondsLeft, switchTimerMode, toggleTimer, useTimer,
  type PomodoroSettings, type TimerMode, type TimerState,
} from './pomodoroTimer';
import { addDays, taskColor, taskTitle } from '../tasks/taskUtils';

const HISTORY_CAP = 10;

const MODE_LABEL: Record<TimerMode, string> = { work: 'Focus', 'short-break': 'Short break', 'long-break': 'Long break' };

type StepKey = 'work' | 'shortBreak' | 'longBreak' | 'rounds';
const STEPPERS: Array<{ key: StepKey; label: string; unit: string; min: number; max: number; step: number }> = [
  { key: 'work',       label: 'Focus length',            unit: 'min', min: 5, max: 120, step: 5 },
  { key: 'shortBreak', label: 'Short break',             unit: 'min', min: 1, max: 30,  step: 1 },
  { key: 'longBreak',  label: 'Long break',              unit: 'min', min: 5, max: 60,  step: 5 },
  { key: 'rounds',     label: 'Rounds before long break', unit: '',   min: 2, max: 12,  step: 1 },
];

function pad(n: number): string { return String(Math.floor(n)).padStart(2, '0'); }
function formatTime(secs: number): string { return `${pad(secs / 60)}:${pad(secs % 60)}`; }
function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * Seconds left on the timer, re-read from the clock once a second while it
 * runs. Display only: a hidden page skips the re-render, the countdown itself
 * keeps going in pomodoroTimer.
 */
function useSecondsLeft(timer: TimerState): number {
  const visible = useIsVisibleRef();
  const running = timer.endsAt != null;
  const subscribe = useCallback((tick: () => void) => {
    if (!running) return () => {};
    const id = setInterval(() => { if (visible.current) tick(); }, 1000);
    return () => clearInterval(id);
  }, [running, visible]);
  return useSyncExternalStore(subscribe, () => secondsLeft(timer));
}

interface PomodoroPanelProps {
  activeTaskId: number | null;
  tasks: Task[];
  events: Event[];
  timelines: Calendar[];
  onClearActive: () => void;
}

/** The Focus page hero: a 220px ring around mm:ss, mode switcher, controls, settings. */
export function PomodoroPanel({ activeTaskId, tasks, events, timelines, onClearActive }: PomodoroPanelProps) {
  const [settings, setSettings] = useState<PomodoroSettings>(readPomodoroSettings);
  const [editing, setEditing]   = useState(false);
  const timer = useTimer();
  const timeLeft = useSecondsLeft(timer);
  const focusVersion = useFocusVersion();
  const { mode, round } = timer;
  const running = timer.endsAt != null;

  useEffect(() => { savePomodoroSettings(settings); }, [settings]);

  function step(key: StepKey, delta: number) {
    const def = STEPPERS.find(s => s.key === key)!;
    const value = Math.min(def.max, Math.max(def.min, settings[key] + delta));
    const next = { ...settings, [key]: value };
    setSettings(next);
    if (!running && key !== 'rounds' && MODE_SETTING[mode] === key) resetTimer(next);
  }

  function toggleDesktopNotif(next: boolean) {
    setSettings(prev => ({ ...prev, desktopNotif: next }));
    try {
      if (next && 'Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
    } catch { /* ignore */ }
  }

  // Space starts/pauses unless a control that already handles Space is focused.
  useShortcuts(useMemo(() => [{
    key: ' ',
    handler: (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button')) return;
      e.preventDefault();
      toggleTimer();
    },
  }], []));

  // Today's completed sessions from the local ledger, oldest first.
  const today = useMemo(() => {
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return sessionsBetween(dayStart, addDays(dayStart, 1));
  }, [focusVersion]); // eslint-disable-line react-hooks/exhaustive-deps -- store read keyed on its version

  const total = timer.length;
  const progress = total > 0 ? 1 - timeLeft / total : 0;
  const ringColor = mode === 'work' ? 'var(--accent)' : 'var(--success)';
  const activeTask = tasks.find(t => t.id === activeTaskId) ?? null;
  const activeColor = activeTask ? taskColor(activeTask, events, timelines) : null;
  const primaryLabel = running ? 'Pause' : timeLeft < total ? 'Resume' : 'Start';

  return (
    <aside className={styles.panel} aria-label="Pomodoro timer">
      <Segmented
        size="sm"
        aria-label="Timer mode"
        value={mode}
        onChange={m => switchTimerMode(m, settings)}
        options={[
          { value: 'work',        label: 'Focus' },
          { value: 'short-break', label: 'Short break' },
          { value: 'long-break',  label: 'Long break' },
        ]}
      />

      <div className={styles.hero}>
        <ProgressRing
          value={progress}
          size={220}
          stroke={10}
          color={ringColor}
          trackColor="var(--bg-inset)"
          aria-label={`${MODE_LABEL[mode]}: ${formatTime(timeLeft)} remaining`}
        >
          <div className={styles.ringInner}>
            <span className={styles.modeLabel}>{MODE_LABEL[mode]}</span>
            <span className={styles.time}>{formatTime(timeLeft)}</span>
            <span className={styles.roundLabel}>Round {round} of {settings.rounds}</span>
          </div>
        </ProgressRing>
        <div className={styles.dots} aria-hidden="true">
          {Array.from({ length: settings.rounds }, (_, i) => (
            <span
              key={i}
              className={[styles.dot, i < round - 1 ? styles.dotDone : i === round - 1 ? styles.dotCurrent : ''].join(' ')}
            />
          ))}
        </div>
      </div>

      <div className={styles.controls}>
        <Button
          variant="primary"
          size="lg"
          icon={running ? Icons.pause : Icons.play}
          kbd="Space"
          className={styles.mainBtn}
          aria-pressed={running}
          onClick={toggleTimer}
        >
          {primaryLabel}
        </Button>
        <IconButton size="lg" variant="ghost" icon={Icons.reset} label="Reset timer" onClick={() => resetTimer(settings)} />
        <IconButton
          size="lg"
          variant="ghost"
          icon={Icons.settings}
          label="Timer settings"
          active={editing}
          aria-expanded={editing}
          onClick={() => setEditing(v => !v)}
        />
      </div>

      <div className={styles.task}>
        <span className={styles.taskLabel}>Focusing on</span>
        {activeTask ? (
          <div className={styles.taskRow}>
            <TLDot color={activeColor ?? 'var(--text-dim)'} size={8} />
            <span className={styles.taskTitle} title={taskTitle(activeTask)}>{taskTitle(activeTask)}</span>
            <IconButton size="sm" icon={Icons.x} label="Clear focus task" onClick={onClearActive} />
          </div>
        ) : (
          <p className={styles.taskHint}>Pick a task on the board to attribute this session to it.</p>
        )}
      </div>

      {editing && (
        <div className={styles.settings} role="group" aria-label="Timer settings">
          {STEPPERS.map(s => (
            <div key={s.key} className={styles.settingRow}>
              <span className={styles.settingLabel}>{s.label}</span>
              <div className={styles.stepper}>
                <IconButton
                  size="sm"
                  icon={Icons.minus}
                  label={`Decrease ${s.label.toLowerCase()}`}
                  disabled={settings[s.key] <= s.min}
                  onClick={() => step(s.key, -s.step)}
                />
                <span className={styles.stepValue}>{settings[s.key]}</span>
                <IconButton
                  size="sm"
                  icon={Icons.plus}
                  label={`Increase ${s.label.toLowerCase()}`}
                  disabled={settings[s.key] >= s.max}
                  onClick={() => step(s.key, s.step)}
                />
              </div>
              <span className={styles.unit}>{s.unit}</span>
            </div>
          ))}
          <Switch
            size="sm"
            label="Sound at session end"
            checked={settings.sound}
            onChange={v => setSettings(prev => ({ ...prev, sound: v }))}
          />
          <Switch
            size="sm"
            label="Desktop notification"
            description="Notify when a session ends"
            checked={settings.desktopNotif}
            onChange={toggleDesktopNotif}
          />
        </div>
      )}

      {today.length > 0 && (
        <Section small title={`Today · ${today.length} ${today.length === 1 ? 'session' : 'sessions'}`}>
          <ul className={styles.history}>
            {today.slice(-HISTORY_CAP).reverse().map((s, i) => (
              <li key={`${s.completed_at}-${i}`} className={styles.historyRow}>
                <span className={styles.historyTime}>{formatClock(s.completed_at)}</span>
                <span className={styles.historyTask}>{s.task || 'No task'}</span>
                <Icon d={Icons.check} size={12} className={styles.historyCheck} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </aside>
  );
}
