import { createContext, useContext, useState, useCallback, useMemo, type ReactNode } from 'react';
import type { Event, TimeBlockDef, AutopilotProposal, AutopilotOverflow, Calendar } from '../types';

type ModalName =
  | 'event-editor'
  | 'availability'
  | 'availability-response'
  | 'ics-import'
  | 'syllabus'
  | 'timeline-editor'
  | 'template-manager'
  | 'weekly-review'
  | 'study-block'
  | 'time-block-template'
  | 'autopilot-review'
  | 'missed-events'
  | 'sync-merge'
  | 'provider-picker'
  | 'caldav-credentials'
  | 'subscribe-drawer'
  | null;

interface ModalState {
  name: ModalName;
  props: Record<string, unknown>;
  // WS5 #2 — the element focused when the modal was opened. ModalShell restores
  // focus here on close (APG modal-dialog pattern). Captured synchronously at
  // open() time, before React commits the modal and moves focus into it.
  invoker: HTMLElement | null;
}

// WS3 #1/#3 — seed values for a NEW event opened in the full editor (quick-create
// "More options" and template-apply). Ignored when an existing `event` is passed.
export interface EventEditorPrefill {
  title?: string;
  calendarId?: number;
  isRecurring?: boolean;
  recurrenceDays?: string;
  description?: string;
}

/**
 * The editor receives the seed fields as `prefill` and `onSaved` as its own
 * prop (modal.props.onSaved), called with the saved event after a successful save.
 */
export interface EventEditorOptions extends EventEditorPrefill {
  onSaved?: (event: Event) => void;
}

interface ModalContextValue {
  modal: ModalState;
  openEventEditor: (event?: Event | null, date?: string, instanceDate?: string, startISO?: string, endISO?: string, options?: EventEditorOptions) => void;
  openAvailability: () => void;
  openAvailabilityResponse: (token: string) => void;
  openICSImport: () => void;
  openSyllabus: () => void;
  openTimelineEditor: (timelineId?: number) => void;
  /** "Manage templates" — list, apply and delete saved event templates. */
  openTemplateManager: () => void;
  openWeeklyReview: (summary: string, weekStart: string) => void;
  openStudyBlock: (deadlineEvent: Event, subject: string) => void;
  openTimeBlockTemplate: (prefillBlocks?: TimeBlockDef[]) => void;
  openAutopilotReview: (proposals: AutopilotProposal[], overflow: AutopilotOverflow[], timelines: Calendar[], onApplied: () => void) => void;
  openMissedEvents:    (items: Event[], truncated: boolean, onReschedule: (event: Event, suggestedStart: string | null, suggestedEnd: string | null) => void) => void;
  openSyncMerge:        (itemId: string) => void;
  openProviderPicker:   (onPicked?: (kind: 'google' | 'caldav_icloud' | 'caldav_generic') => void) => void;
  openCalDAVCredentials:(kind: 'caldav_icloud' | 'caldav_generic', onCreated?: (connectionId: string) => void) => void;
  openSubscribeDrawer:  (connectionId: string) => void;
  close: () => void;
}

const ModalContext = createContext<ModalContextValue | null>(null);

export function ModalProvider({ children }: { children: ReactNode }) {
  const [modal, setModal] = useState<ModalState>({ name: null, props: {}, invoker: null });

  const open = useCallback((name: ModalName, props: Record<string, unknown> = {}) => {
    setModal({ name, props, invoker: (document.activeElement as HTMLElement | null) });
  }, []);

  const close = useCallback(() => setModal(prev => ({ name: null, props: {}, invoker: prev.invoker })), []);

  const value = useMemo<ModalContextValue>(() => ({
    modal,
    openEventEditor:          (event, date, instanceDate, startISO, endISO, options) => {
      const { onSaved, ...prefill } = options ?? {};
      open('event-editor', { event, date, instanceDate, startISO, endISO, prefill, onSaved });
    },
    openAvailability:         () => open('availability'),
    openAvailabilityResponse: (token) => open('availability-response', { token }),
    openICSImport:            () => open('ics-import'),
    openSyllabus:             () => open('syllabus'),
    openTimelineEditor:       (timelineId) => open('timeline-editor', { timelineId }),
    openTemplateManager:      () => open('template-manager'),
    openWeeklyReview:         (summary, weekStart) => open('weekly-review', { summary, weekStart }),
    openStudyBlock:           (deadlineEvent, subject) => open('study-block', { deadlineEvent, subject }),
    openTimeBlockTemplate:    (prefillBlocks) => open('time-block-template', { prefillBlocks: prefillBlocks ?? [] }),
    openAutopilotReview:      (proposals, overflow, timelines, onApplied) => open('autopilot-review', { proposals, overflow, timelines, onApplied }),
    openMissedEvents:         (items, truncated, onReschedule) => open('missed-events', { items, truncated, onReschedule }),
    openSyncMerge:            (itemId) => open('sync-merge', { itemId }),
    openProviderPicker:       (onPicked) => open('provider-picker', { onPicked }),
    openCalDAVCredentials:    (kind, onCreated) => open('caldav-credentials', { kind, onCreated }),
    openSubscribeDrawer:      (connectionId) => open('subscribe-drawer', { connectionId }),
    close,
  }), [modal, open, close]);

  return <ModalContext value={value}>{children}</ModalContext>;
}

export function useModal(): ModalContextValue {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error('useModal must be used inside ModalProvider');
  return ctx;
}

/**
 * Non-throwing variant — returns null when no ModalProvider is above. Used by
 * ModalShell so it can read the captured invoker element when available, but
 * still render standalone (e.g. in a unit test rendered without the provider).
 */
export function useModalOptional(): ModalContextValue | null {
  return useContext(ModalContext);
}
