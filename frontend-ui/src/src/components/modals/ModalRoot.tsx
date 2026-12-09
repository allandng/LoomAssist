/**
 * Reads ModalContext and renders the appropriate modal.
 * Mount this once at the app root (inside all providers). Every modal renders
 * through ModalShell, so all of them share the escape stack, focus trap,
 * invoker focus restore and scrim tokens.
 */
import { useState, useEffect } from 'react';
import { useModal } from '../../contexts/ModalContext';
import { EventEditorModal } from './EventEditorModal';
import { AvailabilityModal } from './AvailabilityModal';
import { ICSImportModal } from './ICSImportModal';
import { SyllabusModal } from './SyllabusModal';
import { CounterProposalModal } from './CounterProposalModal';
import { WeeklyReviewModal } from './WeeklyReviewModal';
import { StudyBlockModal } from './StudyBlockModal';
import { TimeBlockTemplateModal } from './TimeBlockTemplateModal';
import { TimelineEditorModal } from './TimelineEditorModal';
import { TemplateManagerModal } from './TemplateManagerModal';
import { AutopilotReviewModal } from './AutopilotReviewModal';
import { MissedEventsModal } from './MissedEventsModal';
import { SyncMergeModal } from './SyncMergeModal';
import { ProviderPickerModal } from '../connections/ProviderPickerModal';
import { CalDAVCredentialsModal } from '../connections/CalDAVCredentialsModal';
import { SubscribeDrawerModal } from '../connections/SubscribeDrawerModal';
import { listCalendars } from '../../api';
import type { Calendar, Event, TimeBlockDef, AutopilotProposal, AutopilotOverflow } from '../../types';

export function ModalRoot({ onSaved }: { onSaved: () => void }) {
  const { modal } = useModal();
  const [timelines, setTimelines] = useState<Calendar[]>([]);
  // False until the first list arrives, so "no timelines" isn't shown while loading.
  const [timelinesReady, setTimelinesReady] = useState(false);

  // Refresh the timeline list each time a modal opens so a timeline created a
  // moment ago is available in the editor's picker.
  useEffect(() => {
    if (!modal.name) return;
    let cancelled = false;
    listCalendars().then(cals => { if (!cancelled) { setTimelines(cals); setTimelinesReady(true); } }).catch(() => {});
    return () => { cancelled = true; };
  }, [modal.name]);

  if (!modal.name) return null;

  switch (modal.name) {
    case 'event-editor':
      return (
        <EventEditorModal
          event={(modal.props.event as Parameters<typeof EventEditorModal>[0]['event']) ?? null}
          date={modal.props.date as string | undefined}
          instanceDate={modal.props.instanceDate as string | undefined}
          startISO={modal.props.startISO as string | undefined}
          endISO={modal.props.endISO as string | undefined}
          prefill={modal.props.prefill as Parameters<typeof EventEditorModal>[0]['prefill']}
          timelines={timelines}
          onSaved={onSaved}
          onEventSaved={modal.props.onSaved as ((event: Event) => void) | undefined}
        />
      );
    case 'availability':
      return <AvailabilityModal />;
    case 'ics-import':
      return <ICSImportModal timelines={timelines} timelinesReady={timelinesReady} onSaved={onSaved} />;
    case 'syllabus':
      return <SyllabusModal onSaved={onSaved} />;
    case 'availability-response':
      return <CounterProposalModal token={modal.props.token as string} onSaved={onSaved} />;
    case 'weekly-review':
      return (
        <WeeklyReviewModal
          summary={modal.props.summary as string}
          weekStart={modal.props.weekStart as string}
        />
      );
    case 'study-block':
      return (
        <StudyBlockModal
          deadlineEvent={modal.props.deadlineEvent as Event}
          subject={modal.props.subject as string}
          onSaved={onSaved}
        />
      );
    case 'timeline-editor':
      return (
        <TimelineEditorModal
          timelineId={modal.props.timelineId as number | undefined}
          onSaved={onSaved}
        />
      );
    case 'template-manager':
      return <TemplateManagerModal onSaved={onSaved} />;
    case 'time-block-template':
      return (
        <TimeBlockTemplateModal
          prefillBlocks={(modal.props.prefillBlocks as TimeBlockDef[]) ?? []}
          timelines={timelines}
          onSaved={onSaved}
        />
      );
    case 'autopilot-review':
      return (
        <AutopilotReviewModal
          proposals={(modal.props.proposals as AutopilotProposal[]) ?? []}
          overflow={(modal.props.overflow as AutopilotOverflow[]) ?? []}
          timelines={(modal.props.timelines as Calendar[]) ?? timelines}
          onApplied={modal.props.onApplied as () => void}
        />
      );
    case 'missed-events':
      return (
        <MissedEventsModal
          items={(modal.props.items as Event[]) ?? []}
          truncated={(modal.props.truncated as boolean) ?? false}
          onReschedule={modal.props.onReschedule as Parameters<typeof MissedEventsModal>[0]['onReschedule']}
        />
      );
    case 'sync-merge':
      return <SyncMergeModal itemId={modal.props.itemId as string} />;
    case 'provider-picker':
      return (
        <ProviderPickerModal
          onPicked={modal.props.onPicked as ((kind: 'google' | 'caldav_icloud' | 'caldav_generic') => void) | undefined}
        />
      );
    case 'caldav-credentials':
      return (
        <CalDAVCredentialsModal
          kind={modal.props.kind as 'caldav_icloud' | 'caldav_generic'}
          onCreated={modal.props.onCreated as ((connectionId: string) => void) | undefined}
        />
      );
    case 'subscribe-drawer':
      return <SubscribeDrawerModal connectionId={modal.props.connectionId as string} />;
    default:
      return null;
  }
}
