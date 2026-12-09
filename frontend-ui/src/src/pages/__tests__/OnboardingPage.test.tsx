// "Connect a calendar" polls for a new connection. When the local service
// stops answering, the step says so instead of looking idle.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const sync = vi.hoisted(() => ({ error: null as string | null }));

vi.mock('../../components/modals/ModalRoot', () => ({ ModalRoot: () => null }));
vi.mock('../../contexts/AccountContext', () => ({
  useAccount: () => ({ account: null, status: 'local', signInOAuth: vi.fn() }),
}));
vi.mock('../../contexts/ModalContext', () => ({
  useModal: () => ({ openProviderPicker: vi.fn(), openCalDAVCredentials: vi.fn(), openSubscribeDrawer: vi.fn() }),
}));
vi.mock('../../contexts/SyncContext', () => ({
  useSync: () => ({ connections: [], error: sync.error, refreshConnections: vi.fn(async () => {}) }),
}));

import { OnboardingPage } from '../OnboardingPage';

function renderStep(step: number) {
  sessionStorage.setItem('loom:onboarding:step', String(step));
  return render(<MemoryRouter><OnboardingPage /></MemoryRouter>);
}

beforeEach(() => {
  sessionStorage.clear();
  sync.error = null;
});

describe('OnboardingPage connect step', () => {
  it('says when the local service cannot be reached', () => {
    sync.error = 'Failed to fetch';
    renderStep(3);
    expect(screen.getByRole('status')).toHaveTextContent("Can't reach LoomAssist's local service. Retrying…");
  });

  it('stays quiet while the service answers', () => {
    renderStep(3);
    expect(screen.queryByText(/Can't reach/)).not.toBeInTheDocument();
  });
});
