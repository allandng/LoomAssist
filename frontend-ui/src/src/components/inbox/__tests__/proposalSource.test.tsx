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
import { listCalendars, listInboxAll, proposeInboxItem } from '../../../api';

const SLOT = '2026-12-10T14:00:00';

beforeEach(() => {
  localStorage.clear();
  resetInboxProposals();
  vi.mocked(listCalendars).mockResolvedValue(TIMELINES);
  vi.mocked(listInboxAll).mockResolvedValue([makeItem()]);
});

async function proposeFirst() {
  renderInboxPage();
  const row = (await screen.findByText('Call the dentist')).closest('li')!;
  await act(async () => { fireEvent.click(within(row).getByRole('button', { name: 'Propose time' })); });
  return row;
}

describe('proposal source', () => {
  it('labels a fallback slot "First free slot" and says the local AI is off', async () => {
    vi.mocked(proposeInboxItem).mockResolvedValue({ proposed_start: SLOT, proposed_duration: 30, rationale: 'First available slot', source: 'fallback' });
    const row = await proposeFirst();
    expect(within(row).getByText(/^First free slot: /)).toBeInTheDocument();
    expect(within(row).getByText(/Local AI is off/)).toBeInTheDocument();
    expect(within(row).queryByText(/^Proposed: /)).toBeNull();
    expect(within(row).queryByText('First available slot')).toBeNull();
  });

  it('keeps "Proposed" with the rationale when the local AI chose the slot', async () => {
    vi.mocked(proposeInboxItem).mockResolvedValue({ proposed_start: SLOT, proposed_duration: 30, rationale: 'Your afternoon is clear', source: 'ai' });
    const row = await proposeFirst();
    expect(within(row).getByText(/^Proposed: /)).toBeInTheDocument();
    expect(within(row).getByText('Your afternoon is clear')).toBeInTheDocument();
    expect(within(row).queryByText(/Local AI is off/)).toBeNull();
  });

  it('does not repeat the fallback rationale when no slot was found', async () => {
    vi.mocked(proposeInboxItem).mockResolvedValue({ proposed_start: null, proposed_duration: null, rationale: 'First available slot', source: 'fallback' });
    await proposeFirst();
    expect(notificationTexts()).toContain('No slot found | Nothing is free in the next 7 days.');
  });
});
