import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../../api', () => ({
  listEvents: vi.fn(),
  listCalendars: vi.fn(),
  listTasks: vi.fn(),
  listHabits: vi.fn(() => Promise.resolve([])),
  listHabitEntries: vi.fn(() => Promise.resolve([])),
  getCachedWeeklyReview: vi.fn(() => Promise.resolve(null)),
  generateWeeklyReview: vi.fn(),
  getEnergyMap: vi.fn(() => new Promise(() => {})),
  listCourses: vi.fn(() => Promise.resolve([])),
  listAssignments: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../../contexts/ModalContext', () => ({
  useModal: () => ({ openEventEditor: vi.fn(), openWeeklyReview: vi.fn() }),
}));
vi.mock('../../../contexts/AccountContext', () => ({ useAccount: () => ({ account: null }) }));
vi.mock('../../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import * as api from '../../../api';
import { HomePage } from '../../../pages/HomePage';
import type { Event, Calendar } from '../../../types';

const school: Calendar = { id: 1, name: 'School', description: '', color: '#6366F1' };

function event(over: Partial<Event>): Event {
  return {
    id: 1, title: 'Team Standup', start_time: '2026-12-09T09:00:00', end_time: '2026-12-09T09:30:00', calendar_id: 1,
    is_recurring: false, recurrence_days: '', recurrence_end: '', description: '', unique_description: '',
    reminder_minutes: 0, external_uid: '', timezone: 'local', is_all_day: false, skipped_dates: '',
    per_day_times: '', checklist: '', ...over,
  };
}

async function renderHome(events: Event[]) {
  vi.mocked(api.listEvents).mockResolvedValue(events);
  vi.mocked(api.listCalendars).mockResolvedValue([school]);
  vi.mocked(api.listTasks).mockResolvedValue([]);
  render(<MemoryRouter><HomePage /></MemoryRouter>);
  await waitFor(() => expect(screen.getByRole('button', { name: /Events today/ })).toBeInTheDocument());
}

const clock = (h: number, m: number) => new Date(2026, 11, 9, h, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

describe('HomePage events today tile', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 9, 8, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('names the next event instead of a command', async () => {
    await renderHome([event({}), event({ id: 2, title: 'Lab', start_time: '2026-12-09T14:00:00', end_time: '2026-12-09T15:00:00' })]);
    expect(screen.getByRole('button', { name: /Events today/ })).toHaveTextContent(`Next: Team Standup · ${clock(9, 0)}`);
  });

  it('says what is running now', async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 9, 10));
    await renderHome([event({})]);
    expect(screen.getByRole('button', { name: /Events today/ })).toHaveTextContent('Now: Team Standup');
  });

  it('says the day is done once the last event has ended', async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 18, 0));
    await renderHome([event({})]);
    expect(screen.getByRole('button', { name: /Events today/ })).toHaveTextContent('Nothing left today');
  });
});
