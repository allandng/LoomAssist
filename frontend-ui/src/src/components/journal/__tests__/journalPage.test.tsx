import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { JournalPage } from '../../../pages/JournalPage';
import { NotificationsProvider } from '../../../store/notifications';
import { todayYMD } from '../../inbox/timeFormat';
import { journalDraft } from '../journalDraft';
import type { JournalEntry } from '../../../types';

vi.mock('../../../api', () => ({
  listJournal: vi.fn(),
  listEvents: vi.fn(async () => []),
  deleteJournalEntry: vi.fn(),
  transcribeJournal: vi.fn(),
  createJournalText: vi.fn(),
  createJournalEntry: vi.fn(),
  updateJournalEntry: vi.fn(),
}));
import { listJournal } from '../../../api';

function entry(overrides: Partial<JournalEntry> = {}): JournalEntry {
  const date = todayYMD();
  return { id: 1, date, transcript: 'Good day', audio_path: null, mood: 'great', created_at: `${date}T09:00:00`, event_id: null, ...overrides };
}

function renderPage() {
  return render(<NotificationsProvider><JournalPage /></NotificationsProvider>);
}

beforeEach(() => {
  journalDraft.clear();
  vi.mocked(listJournal).mockResolvedValue([entry()]);
});

describe('JournalPage headings', () => {
  it('puts Mood and Entries at level 2 and each day under Entries at level 3', async () => {
    renderPage();
    // The loading skeleton also has an Entries heading, so wait for the loaded list first.
    expect(await screen.findByRole('heading', { level: 3, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Entries' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Mood' })).toBeInTheDocument();
  });
});
