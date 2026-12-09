import { useModal } from '../../contexts/ModalContext';
import { toNaiveLocalISO } from '../../lib/time';
import { buildMutationToast, useNotifications } from '../../store/notifications';
import type { Calendar, InboxItem } from '../../types';
import { effectiveProposal, findScheduledEvent, type useInbox } from './useInbox';
import { useInboxTimeline } from './inboxTimeline';

interface Options {
  timelines: Calendar[];
  /** Runs before the event editor opens, e.g. to close the quick-capture panel. */
  beforeOpenEditor?: () => void;
}

/**
 * The row actions shared by the Inbox page and the quick-capture panel, so
 * both surfaces propose, schedule, adjust and archive the same way.
 */
export function useInboxActions(inbox: ReturnType<typeof useInbox>, { timelines, beforeOpenEditor }: Options) {
  const { openEventEditor } = useModal();
  const { addNotification } = useNotifications();
  const { target, setTarget } = useInboxTimeline(timelines);

  async function propose(item: InboxItem) {
    try {
      const res = await inbox.propose(item.id);
      if (res && !res.proposed_start) {
        // The fallback rationale reads "First available slot", which contradicts "No slot found".
        const message = res.source === 'ai' && res.rationale ? res.rationale : 'Nothing is free in the next 7 days.';
        addNotification({ type: 'warning', title: 'No slot found', message, autoRemoveMs: 6000 });
      }
    } catch {
      addNotification({ type: 'error', title: 'Could not propose a time', message: 'The local AI did not respond.', autoRemoveMs: 6000 });
    }
  }

  async function schedule(item: InboxItem) {
    if (!target) {
      addNotification({ type: 'warning', title: 'No timeline yet', message: 'Create a timeline before scheduling inbox items.', autoRemoveMs: 6000 });
      return;
    }
    try {
      await inbox.schedule(item, target.id);
      addNotification({ type: 'success', title: `Scheduled on ${target.name}`, message: item.text, autoRemoveMs: 4000 });
    } catch {
      addNotification({ type: 'error', title: 'Could not schedule', message: 'The event was not created.', autoRemoveMs: 6000 });
    }
  }

  /**
   * Open the editor on the proposal. The item is archived only once the
   * editor saves, so Adjust then Schedule cannot make a second event.
   */
  function adjust(item: InboxItem) {
    const p = effectiveProposal(item, inbox.proposals[item.id]);
    if (!p.start) return;
    const end = toNaiveLocalISO(new Date(new Date(p.start).getTime() + p.duration * 60_000));
    const archiveOnSave = async () => {
      try {
        await inbox.archive(item.id);
        addNotification({ type: 'success', title: 'Added to calendar', message: 'The inbox item is archived.', autoRemoveMs: 4000 });
      } catch {
        addNotification({ type: 'warning', title: 'The event was saved', message: 'The inbox item is still open. Archive it so it is not scheduled twice.', autoRemoveMs: 8000 });
      }
    };
    beforeOpenEditor?.();
    openEventEditor(null, undefined, undefined, p.start, end, { title: item.text, calendarId: target?.id, onSaved: () => { void archiveOnSave(); } });
  }

  async function openEvent(item: InboxItem) {
    const ev = await findScheduledEvent(item).catch(() => null);
    if (!ev) {
      addNotification({ type: 'warning', title: 'Event not found', message: 'It may have been deleted.', autoRemoveMs: 5000 });
      return;
    }
    beforeOpenEditor?.();
    openEventEditor(ev);
  }

  async function archive(item: InboxItem) {
    try {
      await inbox.archive(item.id);
    } catch {
      addNotification({ type: 'error', title: 'Could not archive', autoRemoveMs: 5000 });
      return;
    }
    addNotification(buildMutationToast({
      verb: 'Archived',
      object: item.text,
      undo: async () => {
        try {
          await inbox.restore(item.id);
        } catch {
          addNotification({ type: 'error', title: 'Could not restore', autoRemoveMs: 5000 });
        }
      },
    }));
  }

  async function restore(item: InboxItem) {
    try {
      await inbox.restore(item.id);
      addNotification({ type: 'success', title: 'Restored to open', message: item.text, autoRemoveMs: 3500 });
    } catch {
      addNotification({ type: 'error', title: 'Could not restore', autoRemoveMs: 5000 });
    }
  }

  return { propose, schedule, adjust, openEvent, archive, restore, target, setTarget };
}
