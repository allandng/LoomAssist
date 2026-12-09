import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CoursesPage } from '../../../pages/CoursesPage';
import { ModalProvider } from '../../../contexts/ModalContext';
import { NotificationsProvider } from '../../../store/notifications';
import { DialogHost } from '../../ui';

/** CoursesPage inside the providers it reads. The test file mocks `api`. */
export function renderCoursesPage() {
  return render(
    <MemoryRouter>
      <NotificationsProvider>
        <ModalProvider>
          <CoursesPage />
          <DialogHost />
        </ModalProvider>
      </NotificationsProvider>
    </MemoryRouter>,
  );
}
