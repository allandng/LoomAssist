import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('../../../api', () => ({
  getCachedWeeklyReview: vi.fn(),
  generateWeeklyReview: vi.fn(),
}));
vi.mock('../../../contexts/ModalContext', () => ({ useModal: () => ({ openWeeklyReview: vi.fn() }) }));
vi.mock('../../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import * as api from '../../../api';
import { WeeklyReviewWidget } from '../WeeklyReviewWidget';

const short = (d: Date) => d.toLocaleDateString([], { month: 'short', day: 'numeric' });

describe('WeeklyReviewWidget', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.mocked(api.getCachedWeeklyReview).mockResolvedValue(null);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('asks for the last full week on a Wednesday, not the current one', async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 10, 0)); // Wed Dec 9
    render(<WeeklyReviewWidget />);

    const lastMonday = new Date(2026, 10, 30); // Mon Nov 30, local midnight
    await waitFor(() => expect(api.getCachedWeeklyReview).toHaveBeenCalledWith(lastMonday.toISOString()));
    expect(screen.getByText(`Last week · ${short(lastMonday)} – ${short(new Date(2026, 11, 6))}`)).toBeInTheDocument();
  });

  it('asks for the week that just ended on a Monday', async () => {
    vi.setSystemTime(new Date(2026, 11, 7, 8, 0)); // Mon Dec 7
    render(<WeeklyReviewWidget />);
    await waitFor(() => expect(api.getCachedWeeklyReview).toHaveBeenCalledWith(new Date(2026, 10, 30).toISOString()));
  });
});
