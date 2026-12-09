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
import { listCalendars, listInbox, listInboxAll, proposeInboxItem } from '../../../api';

beforeEach(() => {
  localStorage.clear();
  resetInboxProposals();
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

describe('inbox load errors', () => {
  it('say the local service did not respond, not "backend"', async () => {
    vi.mocked(listInboxAll).mockRejectedValue(new TypeError('Failed to fetch'));
    renderInboxPage();
    expect(await screen.findByText("Could not load the inbox. LoomAssist's local service did not respond. Retry, or restart the app.")).toBeInTheDocument();
  });
});

describe('inbox page and panel agree', () => {
  it('keeps the key hint out of the page copy', async () => {
    vi.mocked(listInboxAll).mockResolvedValue([]);
    renderInboxPage();
    expect(await screen.findByText('Capture a thought above to schedule it later.')).toBeInTheDocument();
    expect(screen.queryByText(/opens quick capture anywhere/)).toBeNull();
    expect(screen.queryByText(/press I/)).toBeNull();
  });

  it('gives the panel the same empty state with an action that focuses the input', async () => {
    vi.mocked(listInbox).mockResolvedValue([]);
    renderInboxPanel();
    expect(await screen.findByText('Nothing to schedule')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Capture something' }));
    expect(screen.getByRole('textbox', { name: 'Capture a thought or task' })).toHaveFocus();
  });

  it('shows a proposal made on the page in the panel too', async () => {
    const item = makeItem();
    vi.mocked(listInboxAll).mockResolvedValue([item]);
    vi.mocked(listInbox).mockResolvedValue([item]);
    vi.mocked(proposeInboxItem).mockResolvedValue({ proposed_start: '2026-12-10T14:00:00', proposed_duration: 30, rationale: 'First available slot', source: 'fallback' });
    const page = renderInboxPage();
    const row = (await screen.findByText('Call the dentist')).closest('li')!;
    await act(async () => { fireEvent.click(within(row).getByRole('button', { name: 'Propose time' })); });
    page.unmount();

    renderInboxPanel();
    const panelRow = (await screen.findByText('Call the dentist')).closest('li')!;
    expect(within(panelRow).getByText(/^First free slot: /)).toBeInTheDocument();
  });
});
