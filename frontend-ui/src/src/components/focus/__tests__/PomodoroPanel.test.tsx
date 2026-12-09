import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';

vi.mock('../../../api', () => ({ recordPomodoroSession: vi.fn(() => Promise.resolve({})) }));

import * as api from '../../../api';
import { PomodoroPanel } from '../PomodoroPanel';
import { setActiveTaskId, focusMinutesBetween } from '../focusStore';
import type { Task } from '../../../types';

const task: Task = {
  id: 7, event_id: 0, is_complete: false, note: 'Write the report', added_at: '2026-12-01T00:00:00',
  status: 'doing', priority: 'med', due_date: '',
};

function mountPanel() {
  return render(
    <PomodoroPanel activeTaskId={7} tasks={[task]} events={[]} timelines={[]} onClearActive={() => {}} />,
  );
}

const ring = () => screen.getByRole('progressbar');

describe('PomodoroPanel timer', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 9, 0, 0));
    setActiveTaskId(7, task.note);
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('keeps counting after the Focus page unmounts', () => {
    const first = mountPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => { vi.advanceTimersByTime(60_000); });
    first.unmount();

    act(() => { vi.advanceTimersByTime(60_000); });
    mountPanel();
    expect(ring()).toHaveAccessibleName('Focus: 23:00 remaining');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it('records the session when it ends while the page is away', () => {
    const first = mountPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    first.unmount();

    act(() => { vi.advanceTimersByTime(25 * 60_000); });

    expect(api.recordPomodoroSession).toHaveBeenCalledTimes(1);
    expect(api.recordPomodoroSession).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'work', duration_minutes: 25, task_id: 7, task_note: 'Write the report', round_num: 1,
      completed_at: new Date(2026, 11, 9, 9, 25, 0).toISOString(),
    }));
    expect(focusMinutesBetween(new Date(2026, 11, 9), new Date(2026, 11, 10))).toBe(25);

    mountPanel();
    expect(ring()).toHaveAccessibleName('Short break: 05:00 remaining');
    expect(screen.getByText('Today · 1 session')).toBeInTheDocument();
    expect(within(screen.getByRole('list')).getByText('Write the report')).toBeInTheDocument();
  });

  it('pauses and resumes from the time that was left', () => {
    mountPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => { vi.advanceTimersByTime(90_000); });
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    act(() => { vi.advanceTimersByTime(10 * 60_000); });
    expect(ring()).toHaveAccessibleName('Focus: 23:30 remaining');
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    act(() => { vi.advanceTimersByTime(30_000); });
    expect(ring()).toHaveAccessibleName('Focus: 23:00 remaining');
  });
});
