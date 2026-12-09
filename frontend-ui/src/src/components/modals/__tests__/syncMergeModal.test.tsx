import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { SyncMergeModal } from '../SyncMergeModal';
import { Providers } from './harness';
import { makeEvent } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  getReviewItem: vi.fn(),
  listEvents: vi.fn(),
  replaceLocalReview: vi.fn(async () => ({ event_id: 5 })),
  mergeReview: vi.fn(async () => ({ event_id: 5 })),
}));
vi.mock('../../../contexts/SyncContext', () => ({ useSync: () => ({ refreshStatuses: vi.fn(async () => {}) }) }));
import { getReviewItem, listEvents, replaceLocalReview, mergeReview } from '../../../api';

const local = makeEvent({ id: 5, title: 'Team sync', location: 'Room 4' });

function renderMerge() {
  render(<Providers><SyncMergeModal itemId="r1" /></Providers>);
  return screen.findByRole('button', { name: 'Replace local' });
}

describe('SyncMergeModal', () => {
  beforeEach(() => {
    vi.mocked(replaceLocalReview).mockClear();
    vi.mocked(getReviewItem).mockResolvedValue({
      id: 'r1', connection_calendar_id: 'cc', kind: 'incoming_duplicate', local_event_id: 5,
      incoming_payload: { ...local, title: 'Team sync (Google)', location: 'Room 9' },
      match_score: 0.9, match_reasons: [], created_at: '', connection_display_name: 'Google',
    } as unknown as Awaited<ReturnType<typeof getReviewItem>>);
    vi.mocked(listEvents).mockResolvedValue([local]);
  });

  it('asks before replacing the local event and does nothing when cancelled', async () => {
    fireEvent.click(await renderMerge());
    const dialog = await screen.findByRole('alertdialog', { name: 'Replace your local event?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(dialog.isConnected).toBe(false));
    expect(replaceLocalReview).not.toHaveBeenCalled();
  });

  it('asks before discarding changed picks, and not before', async () => {
    await renderMerge();
    const discardBar = () => screen.queryByRole('alertdialog', { name: 'Discard changes?' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(discardBar()).toBeNull();

    fireEvent.click(screen.getByRole('cell', { name: 'Use local title' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(discardBar()).toBeTruthy();
  });

  it('explains a failed load in words, not the raw error', async () => {
    vi.mocked(getReviewItem).mockRejectedValueOnce(new Error('HTTP 500: sqlite3.OperationalError'));
    render(<Providers><SyncMergeModal itemId="r1" /></Providers>);
    expect(await screen.findByText('Couldn’t load this review item. Try again from Sync review.')).toBeTruthy();
    expect(screen.queryByText(/sqlite3/)).toBeNull();
  });

  it('explains a failed merge in words and keeps the modal open', async () => {
    vi.mocked(mergeReview).mockRejectedValueOnce(new Error('HTTP 409: etag mismatch'));
    await renderMerge();
    fireEvent.click(screen.getByRole('button', { name: /Save merge/ }));
    expect(await screen.findByText('Couldn’t save the merge. Try again.')).toBeTruthy();
    expect(screen.queryByText(/etag/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Replace local' })).toBeTruthy();
  });

  it('replaces the local event once confirmed', async () => {
    fireEvent.click(await renderMerge());
    await screen.findByRole('alertdialog', { name: 'Replace your local event?' });
    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    await waitFor(() => expect(replaceLocalReview).toHaveBeenCalledWith('r1'));
  });
});
