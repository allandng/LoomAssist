import type { useNotifications } from '../../../store/notifications';
import type { useUndo } from '../../../contexts/UndoContext';
import type { useModal } from '../../../contexts/ModalContext';
import type { Event } from '../../../types';

/** Latest context values, refreshed on every render of the harness probe. */
export const probe = {} as {
  undo: ReturnType<typeof useUndo>;
  notifications: ReturnType<typeof useNotifications>['notifications'];
  modal: ReturnType<typeof useModal>;
};

export const titles = () => probe.notifications.map(n => n.title);

export function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: 1,
    title: 'Standup',
    start_time: '2026-04-20T09:00:00',
    end_time: '2026-04-20T09:30:00',
    calendar_id: 1,
    is_recurring: false,
    recurrence_days: '',
    recurrence_end: '',
    description: '',
    unique_description: '',
    reminder_minutes: 0,
    external_uid: '',
    timezone: 'local',
    is_all_day: false,
    skipped_dates: '',
    per_day_times: '',
    checklist: '',
    ...overrides,
  };
}
