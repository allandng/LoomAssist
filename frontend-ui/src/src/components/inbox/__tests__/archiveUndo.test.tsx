import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { makeItem, notificationTexts, renderInboxPage, TIMELINES } from './renderInbox';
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
import { deleteInboxItem, listCalendars, listInboxAll, patchInboxItem } from '../../../api';

beforeEach(() => {
  localStorage.clear();
  resetInboxProposals();
  vi.mocked(listCalendars).mockResolvedValue(TIMELINES);
  vi.mocked(listInboxAll).mockResolvedValue([makeItem()]);
  vi.mocked(deleteInboxItem).mockResolvedValue(makeItem({ archived: true }));
  vi.mocked(patchInboxItem).mockResolvedValue(makeItem());
});

describe('archive', () => {
  it('confirms with a toast whose Undo restores the item', async () => {
    renderInboxPage();
    const row = (await screen.findByText('Call the dentist')).closest('li')!;
    await act(async () => { fireEvent.click(within(row).getByRole('button', { name: 'Archive' })); });
    expect(notificationTexts()).toContain('Archived "Call the dentist"');
    const toasts = screen.getByRole('list', { name: 'Notifications' });
    await act(async () => { fireEvent.click(within(toasts).getByRole('button', { name: 'Undo' })); });
    expect(patchInboxItem).toHaveBeenCalledWith(1, { archived: false });
  });
});
