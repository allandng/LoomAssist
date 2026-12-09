import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../../contexts/SyncContext', () => ({ useSync: () => ({ connections: [] }) }));

import { SourceBadge } from '../SourceBadge';

const NOW = new Date(2026, 11, 9, 12);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

function badgeAt(syncedAt: Date) {
  render(<MemoryRouter><SourceBadge connectionCalendarId="cc-1" lastSyncedAt={syncedAt.toISOString()} /></MemoryRouter>);
}

describe('SourceBadge says when the event last synced, in the app-wide wording', () => {
  it('minutes ago', () => {
    badgeAt(new Date(2026, 11, 9, 11, 55));
    expect(screen.getByText('· synced 5m ago')).toBeInTheDocument();
  });

  it('yesterday', () => {
    badgeAt(new Date(2026, 11, 8, 6));
    expect(screen.getByText('· synced yesterday')).toBeInTheDocument();
  });
});
