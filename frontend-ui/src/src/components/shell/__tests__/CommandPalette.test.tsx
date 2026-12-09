// The palette's "Weekly review" opens the same week as Home's "Last week":
// the last week that has fully ended, on any weekday.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({
  getCachedWeeklyReview: vi.fn(async () => ({ markdown: 'review' })),
  generateWeeklyReview: vi.fn(),
}));
const openWeeklyReview = vi.hoisted(() => vi.fn());

vi.mock('../../../api', () => ({
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listCalendars: vi.fn(async () => []),
  runAllSync: vi.fn(async () => {}),
  getCachedWeeklyReview: api.getCachedWeeklyReview,
  generateWeeklyReview: api.generateWeeklyReview,
}));
vi.mock('../../../contexts/ModalContext', () => ({
  useModal: () => ({ openEventEditor: vi.fn(), openTimelineEditor: vi.fn(), openSyllabus: vi.fn(), openWeeklyReview, openTemplateManager: vi.fn() }),
}));
vi.mock('../../../contexts/CalendarNavContext', () => ({ useCalendarNav: () => ({ setView: vi.fn(), goToday: vi.fn() }) }));
vi.mock('../../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import { CommandPalette } from '../../CommandPalette';

// jsdom has no layout, so no scrollIntoView for the active row.
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => { vi.useRealTimers(); });

describe('CommandPalette weekly review', () => {
  it('asks for the last full week on a Wednesday', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0), toFake: ['Date'] });
    render(<MemoryRouter><CommandPalette open onClose={() => {}} /></MemoryRouter>);
    fireEvent.change(screen.getByRole('combobox', { name: 'Command or search' }), { target: { value: 'Weekly review' } });
    fireEvent.click(screen.getByRole('option', { name: /Weekly review/ }));
    await act(async () => { await Promise.resolve(); });
    expect(api.getCachedWeeklyReview).toHaveBeenCalledWith(new Date(2026, 10, 30).toISOString());
  });
});
