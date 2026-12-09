import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { makeItem, renderInboxPage, TIMELINES } from './renderInbox';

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
import { listCalendars, listInboxAll } from '../../../api';

beforeEach(() => {
  localStorage.clear();
  vi.mocked(listCalendars).mockResolvedValue(TIMELINES);
});

describe('inbox filters', () => {
  it('are tabs that carry their counts', async () => {
    vi.mocked(listInboxAll).mockResolvedValue([
      makeItem({ id: 1 }),
      makeItem({ id: 2, text: 'Book flights' }),
      makeItem({ id: 3, text: 'Old idea', archived: true }),
    ]);
    renderInboxPage();
    await screen.findByText('Book flights');
    // The kit's Tabs join label and count with no space in the accessible name ("Open2").
    expect(screen.getByRole('tab', { name: /^Open\s*2$/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: /^Archived\s*1$/ }));
    expect(screen.getByText('Old idea')).toBeInTheDocument();
    expect(screen.queryByText('Book flights')).toBeNull();
  });
});
