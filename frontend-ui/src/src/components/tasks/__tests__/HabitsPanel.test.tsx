import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../../../api', () => ({
  listHabits: vi.fn(),
  listHabitEntries: vi.fn(),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
  logHabit: vi.fn(),
  deleteHabitEntry: vi.fn(),
}));
vi.mock('../../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import * as api from '../../../api';
import { HabitsPanel } from '../HabitsPanel';
import type { Habit } from '../../../types';

function habit(id: number, name: string, color: string): Habit {
  return { id, name, color, target_per_week: 5, created_at: '2026-12-01T00:00:00' };
}

const todayLabel = () =>
  `${new Date(2026, 11, 9).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}, done`;

describe('HabitsPanel done days', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 10, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('picks dark ink on a light habit color and light ink on a dark one', async () => {
    vi.mocked(api.listHabits).mockResolvedValue([habit(1, 'Stretch', '#F59E0B'), habit(2, 'Read', '#1E3A8A')]);
    vi.mocked(api.listHabitEntries).mockImplementation(async id => [{ id: id * 10, habit_id: id, date: '2026-12-09', count: 1 }]);
    render(<HabitsPanel />);

    const stretch = await screen.findByRole('group', { name: 'Stretch, this week' });
    const read = screen.getByRole('group', { name: 'Read, this week' });
    const day = (group: HTMLElement) =>
      [...group.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === todayLabel())!;

    expect(day(stretch).style.color).toBe('var(--ink-on-light)');
    expect(day(read).style.color).toBe('var(--ink-on-dark)');
  });
});
