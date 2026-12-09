// "No connections yet" is a claim about the list. It shows only once the list
// has loaded and the local service answered.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const sync = vi.hoisted(() => ({
  loaded: true,
  error: null as string | null,
  refreshConnections: vi.fn(async () => {}),
}));

vi.mock('../../contexts/SyncContext', () => ({
  useSync: () => ({ connections: [], loaded: sync.loaded, error: sync.error, refreshConnections: sync.refreshConnections }),
}));
vi.mock('../../contexts/ModalContext', () => ({ useModal: () => ({ openProviderPicker: vi.fn() }) }));
vi.mock('../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import { ConnectionsSettingsPage } from '../ConnectionsSettingsPage';

function renderPage() {
  return render(<MemoryRouter initialEntries={['/settings/connections']}><ConnectionsSettingsPage /></MemoryRouter>);
}

beforeEach(() => {
  sync.loaded = true;
  sync.error = null;
  sync.refreshConnections.mockClear();
});

describe('ConnectionsSettingsPage', () => {
  it('shows loading rows, not the empty state, before the list arrives', () => {
    sync.loaded = false;
    renderPage();
    expect(screen.getByRole('status', { name: 'Loading connections' })).toBeInTheDocument();
    expect(screen.queryByText('No connections yet')).not.toBeInTheDocument();
  });

  it('shows an error with Retry when the service is down', () => {
    sync.error = 'Failed to fetch';
    renderPage();
    expect(screen.getByText("Couldn't load connections")).toBeInTheDocument();
    expect(screen.queryByText('No connections yet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(sync.refreshConnections).toHaveBeenCalledTimes(1);
  });

  it('shows the empty state once an empty list has loaded', () => {
    renderPage();
    expect(screen.getByText('No connections yet')).toBeInTheDocument();
  });
});
