import { useLayoutEffect, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { NotificationsProvider, useNotifications } from '../../../store/notifications';
import { UndoProvider, useUndo } from '../../../contexts/UndoContext';
import { ModalProvider, useModal } from '../../../contexts/ModalContext';
import { DialogHost } from '../../ui';
import { probe } from './fixtures';

function Probe() {
  const undo = useUndo();
  const { notifications } = useNotifications();
  const modal = useModal();
  useLayoutEffect(() => { Object.assign(probe, { undo, notifications, modal }); });
  return null;
}

/** The provider stack App.tsx mounts around ModalRoot, plus the confirm() host. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <NotificationsProvider>
        <UndoProvider>
          <ModalProvider>
            <Probe />
            {children}
            <DialogHost />
          </ModalProvider>
        </UndoProvider>
      </NotificationsProvider>
    </MemoryRouter>
  );
}
