import { render, screen, within } from '@testing-library/react';
import { InboxPage } from '../../../pages/InboxPage';
import { InboxPanel } from '../InboxPanel';
import { InboxProviders } from './InboxProviders';
import type { Calendar, InboxItem } from '../../../types';

export function makeItem(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: 1,
    text: 'Call the dentist',
    created_at: '2026-12-09T08:00:00',
    proposed_start: null,
    proposed_duration: null,
    scheduled_event_id: null,
    archived: false,
    ...overrides,
  };
}

export const TIMELINES: Calendar[] = [
  { id: 1, name: 'Personal', description: '', color: '#6366F1' },
  { id: 2, name: 'Work', description: '', color: '#22C55E' },
];

export function renderInboxPage() {
  return render(<InboxProviders><InboxPage /></InboxProviders>);
}

export function renderInboxPanel(onClose: () => void = () => {}) {
  return render(<InboxProviders><InboxPanel onClose={onClose} timelines={TIMELINES} /></InboxProviders>);
}

/** Text of every notification, as "title | message". */
export function notificationTexts(): string[] {
  return within(screen.getByRole('list', { name: 'Notifications' }))
    .queryAllByRole('listitem')
    .map(li => li.firstChild?.textContent ?? '');
}
