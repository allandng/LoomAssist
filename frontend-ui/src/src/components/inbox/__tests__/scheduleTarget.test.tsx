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
import { listCalendars, listInbox, listInboxAll, scheduleInboxItem } from '../../../api';

const proposed = makeItem({ proposed_start: '2026-12-10T14:00:00', proposed_duration: 30 });

beforeEach(() => {
  localStorage.clear();
  resetInboxProposals();
  vi.mocked(scheduleInboxItem).mockReset();
  vi.mocked(scheduleInboxItem).mockResolvedValue({ ...proposed, scheduled_event_id: 5, archived: true });
  vi.mocked(listCalendars).mockResolvedValue(TIMELINES);
  vi.mocked(listInboxAll).mockResolvedValue([proposed]);
});

async function findRow() {
  return (await screen.findByText('Call the dentist')).closest('li')!;
}

describe('schedule target timeline', () => {
  it('names the timeline Schedule writes to, and schedules to the one picked', async () => {
    renderInboxPage();
    const row = await findRow();
    fireEvent.click(await within(row).findByRole('button', { name: 'Schedule to Personal' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Work/ }));
    expect(within(row).getByRole('button', { name: 'Schedule to Work' })).toBeInTheDocument();
    await act(async () => { fireEvent.click(within(row).getByRole('button', { name: 'Schedule' })); });
    expect(scheduleInboxItem).toHaveBeenCalledWith(1, '2026-12-10T14:00:00', expect.any(String), 2);
  });

  it('schedules from the quick-capture panel to the same timeline', async () => {
    localStorage.setItem('loom:inbox:timeline', '2');
    vi.mocked(listInbox).mockResolvedValue([proposed]);
    renderInboxPanel();
    const row = await findRow();
    expect(within(row).getByText('Work')).toBeInTheDocument();
    await act(async () => { fireEvent.click(within(row).getByRole('button', { name: 'Schedule' })); });
    expect(scheduleInboxItem).toHaveBeenCalledWith(1, '2026-12-10T14:00:00', expect.any(String), 2);
  });

  it('remembers the last timeline picked', async () => {
    localStorage.setItem('loom:inbox:timeline', '2');
    renderInboxPage();
    const row = await findRow();
    expect(await within(row).findByRole('button', { name: 'Schedule to Work' })).toBeInTheDocument();
  });
});
