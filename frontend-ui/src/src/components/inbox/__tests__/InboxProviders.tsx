import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { ModalProvider, useModal } from '../../../contexts/ModalContext';
import { NotificationsProvider, useNotifications } from '../../../store/notifications';
import type { Event } from '../../../types';

/** Renders the open modal, its onSaved hook and the notifications so tests can read them. */
function Probe() {
  const { modal } = useModal();
  const { notifications } = useNotifications();
  const onSaved = modal?.props.onSaved;
  return (
    <>
      <output aria-label="Open modal">{modal?.name ?? ''}</output>
      {typeof onSaved === 'function' && (
        <button type="button" onClick={() => onSaved({ id: 99, title: 'Saved event' } as Event)}>Simulate editor save</button>
      )}
      <ul aria-label="Notifications">
        {notifications.map(n => (
          <li key={n.id}>
            <span>{n.message ? `${n.title} | ${n.message}` : n.title}</span>
            {n.actionLabel && n.actionFn && <button type="button" onClick={() => { void n.actionFn?.(); }}>{n.actionLabel}</button>}
          </li>
        ))}
      </ul>
    </>
  );
}

export function InboxProviders({ children }: { children: ReactNode }) {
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
