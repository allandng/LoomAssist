import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { AutopilotReviewModal } from '../AutopilotReviewModal';
import { WeeklyReviewModal } from '../WeeklyReviewModal';
import { Providers } from './harness';
import { makeEvent } from './fixtures';
import type { AutopilotProposal, Calendar } from '../../../types';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  createEvent: vi.fn(async (p: { title: string }) => ({ event: makeEvent({ id: 50, title: p.title }), conflicts: [] })),
  deleteEvent: vi.fn(async () => undefined),
  getWeeklyReview: vi.fn(async () => ({ summary: 'x' })),
}));
import { createEvent } from '../../../api';

const timelines: Calendar[] = [
  { id: 1, name: 'Work', description: '', color: '#6366f1' },
  { id: 2, name: 'Home', description: '', color: '#22c55e' },
];
const proposal: AutopilotProposal = {
  task_id: 9, task_title: 'Write essay', start: '2026-04-21T10:00:00', end: '2026-04-21T11:00:00', rationale: 'Due soon',
};

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}

describe('AutopilotReviewModal', () => {
  beforeEach(() => { localStorage.clear(); vi.mocked(createEvent).mockClear(); });

  it('offers the task board when there is nothing to schedule', () => {
    render(<Providers><Where /><AutopilotReviewModal proposals={[]} overflow={[]} timelines={timelines} onApplied={vi.fn()} /></Providers>);
    fireEvent.click(screen.getByRole('button', { name: 'Open task board' }));
    expect(screen.getByTestId('where').textContent).toBe('/tasks');
  });

  it('adds blocks to the chosen timeline and remembers it for next time', async () => {
    const view = render(<Providers><AutopilotReviewModal proposals={[proposal]} overflow={[]} timelines={timelines} onApplied={vi.fn()} /></Providers>);
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Timeline'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Add 1 to calendar/ }));
    await waitFor(() => expect(createEvent).toHaveBeenCalledWith(expect.objectContaining({ calendar_id: 2 })));
    view.unmount();

    render(<Providers><AutopilotReviewModal proposals={[proposal]} overflow={[]} timelines={timelines} onApplied={vi.fn()} /></Providers>);
    expect((screen.getByLabelText('Timeline') as HTMLSelectElement).value).toBe('2');
  });
});

describe('WeeklyReviewModal', () => {
  it('reads Generate with no summary and Generate again with one', () => {
    const view = render(<Providers><WeeklyReviewModal summary="" weekStart="2026-04-20T00:00:00" /></Providers>);
    expect(screen.getByRole('button', { name: 'Generate' })).toBeTruthy();
    view.unmount();

    render(<Providers><WeeklyReviewModal summary="## Week" weekStart="2026-04-20T00:00:00" /></Providers>);
    expect(screen.getByRole('button', { name: 'Generate again' })).toBeTruthy();
  });
});
