// The account row reports sync state. In local mode with no connections there
// is nothing to sync, so the calendar's own refetch label ("Synced just now")
// must not turn the row green.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Connection } from '../../../api';

const state = vi.hoisted(() => ({
  connections: [] as unknown[],
  syncStatus: null as { label: string; error: boolean } | null,
}));

vi.mock('../../../contexts/AccountContext', () => ({
  useAccount: () => ({ account: null, status: 'local' }),
}));
vi.mock('../../../contexts/SyncContext', () => ({
  useSync: () => ({ connections: state.connections, reviewCount: 0 }),
}));
vi.mock('../../../contexts/CalendarNavContext', () => ({
  useCalendarNav: () => ({ syncStatus: state.syncStatus }),
}));

import { SidebarAccount } from '../SidebarAccount';

const conn = { id: 'c1', status: 'connected', display_name: 'Google' } as Connection;

function renderRow() {
  return render(<MemoryRouter><SidebarAccount /></MemoryRouter>);
}

beforeEach(() => {
  state.connections = [];
  state.syncStatus = null;
});

describe('SidebarAccount', () => {
  it('says "Not syncing" in local mode with no connections, whatever the calendar reports', () => {
    state.syncStatus = { label: 'Synced just now', error: false };
    renderRow();
    expect(screen.getByText('Not syncing')).toBeInTheDocument();
    expect(screen.queryByText('Synced just now')).not.toBeInTheDocument();
  });

  it('does not report a calendar load error as a sync failure when nothing syncs', () => {
    state.syncStatus = { label: 'Sync failed', error: true };
    renderRow();
    expect(screen.getByText('Not syncing')).toBeInTheDocument();
  });

  it('shows the calendar sync label once a connection exists', () => {
    state.connections = [conn];
    state.syncStatus = { label: 'Synced 3m ago', error: false };
    renderRow();
    expect(screen.getByText('Synced 3m ago')).toBeInTheDocument();
  });
});
