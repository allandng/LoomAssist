import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';

vi.mock('../../../contexts/ModalContext', () => ({ useModal: () => ({ openEventEditor: vi.fn() }) }));

import { FocusSidebar } from '../FocusSidebar';
import type { Event, Calendar } from '../../../types';

const school: Calendar = { id: 1, name: 'School', description: '', color: '#6366F1' };
const standup = {
  id: 1, title: 'Team Standup', start_time: '2026-12-09T09:00:00', end_time: '2026-12-09T09:30:00', calendar_id: 1,
  is_recurring: false, recurrence_days: '', recurrence_end: '', description: '', unique_description: '',
  reminder_minutes: 0, external_uid: '', timezone: 'local', is_all_day: false, skipped_dates: '',
  per_day_times: '', checklist: '',
} as Event;

function renderSidebar(loading: boolean, events: Event[] = []) {
  return render(
    <FocusSidebar
      tasks={[]} events={events} timelines={[school]} loading={loading}
      onlyIncomplete={false} onToggleOnlyIncomplete={() => {}}
    />,
  );
}

describe('FocusSidebar', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 9, 29));
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });

  it('does not claim an empty day while the data is still loading', () => {
    renderSidebar(true);
    expect(screen.queryByText('Nothing left today')).not.toBeInTheDocument();
    expect(screen.queryByText(/Pin a task/)).not.toBeInTheDocument();
    expect(screen.getByRole('status', { name: "Loading today's schedule" })).toHaveAttribute('aria-busy', 'true');
  });

  it('says the day is clear once loaded with nothing left', () => {
    renderSidebar(false);
    expect(screen.getByText('Nothing left today')).toBeInTheDocument();
  });

  it('skips the clock refresh while the window is hidden', () => {
    renderSidebar(false, [standup]);
    expect(screen.getByText('Team Standup')).toBeInTheDocument();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    act(() => { document.dispatchEvent(new globalThis.Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(2 * 60_000); });
    expect(screen.getByText('Team Standup')).toBeInTheDocument();

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    act(() => { document.dispatchEvent(new globalThis.Event('visibilitychange')); });
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.queryByText('Team Standup')).not.toBeInTheDocument();
  });
});
