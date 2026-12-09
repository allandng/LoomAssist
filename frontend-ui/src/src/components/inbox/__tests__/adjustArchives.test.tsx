import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { makeItem, renderInboxPage, renderInboxPanel, TIMELINES } from './renderInbox';
import { resetInboxProposals } from '../useInbox';

vi.mock('../../../api', () => ({
  listInbox: vi.fn(),
  listInboxAll: vi.fn(),
  listCalendars: vi.fn(),
  listEvents: vi.fn(async () => []),
  createInboxItem: vi.fn(),
  proposeInboxItem: vi.fn(),
  scheduleInboxItem: vi.fn(),
  deleteInboxItem: vi.fn(),
  patchInboxItem: vi.fn(),
}));
import { deleteInboxItem, listCalendars, listInbox, listInboxAll } from '../../../api';

const proposed = makeItem({ proposed_start: '2026-12-10T14:00:00', proposed_duration: 30 });

beforeEach(() => {
  localStorage.clear();
  resetInboxProposals();
  vi.mocked(deleteInboxItem).mockReset();
  vi.mocked(deleteInboxItem).mockResolvedValue({ ...proposed, archived: true });
  vi.mocked(listCalendars).mockResolvedValue(TIMELINES);
  vi.mocked(listInboxAll).mockResolvedValue([proposed]);
  vi.mocked(listInbox).mockResolvedValue([proposed]);
});

async function adjust() {
  const row = (await screen.findByText('Call the dentist')).closest('li')!;
  fireEvent.click(within(row).getByRole('button', { name: 'Adjust' }));
  expect(screen.getByRole('status', { name: 'Open modal' })).toHaveTextContent('event-editor');
}

describe('Adjust', () => {
  it('archives the item only after the editor saves the event', async () => {
    renderInboxPage();
    await adjust();
    expect(deleteInboxItem).not.toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Simulate editor save' })); });
    expect(deleteInboxItem).toHaveBeenCalledWith(1);
  });

  it('does the same from the quick-capture panel after it closes', async () => {
    const onClose = vi.fn();
    renderInboxPanel(onClose);
    await adjust();
    expect(onClose).toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Simulate editor save' })); });
    expect(deleteInboxItem).toHaveBeenCalledWith(1);
  });
});
