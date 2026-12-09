import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { InboxPage } from '../../../pages/InboxPage';
import { InboxPanel } from '../InboxPanel';
import { ModalProvider, useModal } from '../../../contexts/ModalContext';
import { NotificationsProvider, useNotifications } from '../../../store/notifications';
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

/** Exposes the open modal and the notification list for assertions. */
export const probe: {
  modal?: ReturnType<typeof useModal>['modal'];
  notifications: ReturnType<typeof useNotifications>['notifications'];
} = { notifications: [] };

function Probe() {
  probe.modal = useModal().modal;
  probe.notifications = useNotifications().notifications;
  return null;
}

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MemoryRouter>
      <NotificationsProvider>
        <ModalProvider>
          {children}
          <Probe />
        </ModalProvider>
      </NotificationsProvider>
    </MemoryRouter>
  );
}

export function renderInboxPage() {
  return render(<Providers><InboxPage /></Providers>);
}

export function renderInboxPanel(onClose: () => void = () => {}) {
  return render(<Providers><InboxPanel onClose={onClose} timelines={TIMELINES} /></Providers>);
}
