// Sync review: "Replace local" overwrites the local event and "Reject &
// remember" hides future matches, so both confirm first, on the button and on
// the key. Approve and plain Reject stay one step. A failed load never claims
// the queue is empty.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { SyncReviewItem } from '../../api';

vi.mock('../../api', () => ({
  listReview: vi.fn(),
  listEvents: vi.fn(),
  approveReview: vi.fn(),
  replaceLocalReview: vi.fn(),
  rejectReview: vi.fn(),
}));
vi.mock('../../contexts/ModalContext', () => ({ useModal: () => ({ openSyncMerge: vi.fn() }) }));
vi.mock('../../contexts/SyncContext', () => ({ useSync: () => ({ refreshStatuses: vi.fn(async () => {}) }) }));
vi.mock('../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import * as api from '../../api';
import { DialogHost } from '../../components/ui';
import { getPendingDialog, popDialog } from '../../components/ui/dialogStore';
import { SyncReviewPage } from '../SyncReviewPage';

const item: SyncReviewItem = {
  id: 'r1',
  connection_calendar_id: 'cc1',
  connection_display_name: 'Google',
  kind: 'incoming_duplicate',
  local_event_id: 7,
  incoming_payload: { title: 'Standup', start_time: '2026-12-09T09:00:00', end_time: '2026-12-09T09:15:00' },
  match_score: 0.92,
  match_reasons: [],
  created_at: '2026-12-09T08:00:00',
} as unknown as SyncReviewItem;

function renderPage() {
  return render(<MemoryRouter><DialogHost /><SyncReviewPage /></MemoryRouter>);
}

async function ready() {
  renderPage();
  await screen.findByRole('heading', { name: 'Standup' });
}

const page = () => screen.getByRole('listbox', { name: 'Review queue' });

beforeEach(() => {
  vi.mocked(api.listReview).mockReset().mockResolvedValue([item]);
  vi.mocked(api.listEvents).mockReset().mockResolvedValue([]);
  vi.mocked(api.replaceLocalReview).mockReset().mockResolvedValue({ event_id: 7 });
  vi.mocked(api.rejectReview).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(api.approveReview).mockReset().mockResolvedValue({ event_id: 8 });
});

// The dialog queue is module state; a test that leaves a confirm open must not
// hand it to the next test.
afterEach(() => {
  for (let d = getPendingDialog(); d; d = getPendingDialog()) {
    if (d.kind === 'confirm') d.resolve(false); else d.resolve(null);
    popDialog();
  }
});

describe('SyncReviewPage destructive actions', () => {
  it('asks before Replace local and does nothing on cancel', async () => {
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Replace local' }));
    await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Cancel' })); });
    expect(api.replaceLocalReview).not.toHaveBeenCalled();
  });

  it('replaces the local event after the confirm', async () => {
    await ready();
    fireEvent.click(screen.getByRole('button', { name: 'Replace local' }));
    await screen.findByRole('alertdialog');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Replace' })); });
    await waitFor(() => expect(api.replaceLocalReview).toHaveBeenCalledWith('r1'));
  });

  it('asks before the L key replaces', async () => {
    await ready();
    fireEvent.keyDown(page(), { key: 'l' });
    await screen.findByRole('alertdialog');
    expect(api.replaceLocalReview).not.toHaveBeenCalled();
  });

  it('asks before Shift+R rejects and remembers', async () => {
    await ready();
    fireEvent.keyDown(page(), { key: 'R', shiftKey: true });
    await screen.findByRole('alertdialog');
    expect(api.rejectReview).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Reject and remember' })); });
    await waitFor(() => expect(api.rejectReview).toHaveBeenCalledWith('r1', true));
  });

  it('keeps plain Reject one step', async () => {
    await ready();
    fireEvent.keyDown(page(), { key: 'r' });
    await waitFor(() => expect(api.rejectReview).toHaveBeenCalledWith('r1', false));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('SyncReviewPage load error', () => {
  it('shows the error with Retry and never says the queue is empty', async () => {
    vi.mocked(api.listReview).mockRejectedValue(new Error('Backend unreachable'));
    renderPage();
    expect(await screen.findAllByText('Backend unreachable')).not.toHaveLength(0);
    expect(screen.queryByText('Nothing to review')).not.toBeInTheDocument();
    expect(screen.queryByText(/Nothing waiting/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' }).length).toBeGreaterThan(0);
  });
});
