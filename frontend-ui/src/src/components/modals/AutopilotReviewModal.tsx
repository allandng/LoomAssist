import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModalShell, ModalFooter, ModalStack } from './ModalShell';
import { Button, Checkbox, Badge, EmptyState, Field, Select, Icon, Icons } from '../ui';
import { useModal } from '../../contexts/ModalContext';
import { useUndo } from '../../contexts/UndoContext';
import { useNotifications } from '../../store/notifications';
import { createEvent, deleteEvent } from '../../api';
import type { AutopilotProposal, AutopilotOverflow, Calendar, EventCreate } from '../../types';
import styles from './AutopilotReviewModal.module.css';

interface Props {
  proposals: AutopilotProposal[];
  overflow: AutopilotOverflow[];
  timelines: Calendar[];
  onApplied: () => void;
}

function blockPayload(p: AutopilotProposal, calendarId: number): EventCreate {
  return {
    title: p.task_title,
    start_time: p.start,
    end_time: p.end,
    calendar_id: calendarId,
    is_recurring: false,
    recurrence_days: '',
    recurrence_end: '',
    description: `Autopilot: ${p.rationale}`,
    unique_description: '',
    reminder_minutes: 0,
    external_uid: '',
    timezone: 'local',
    is_all_day: false,
    skipped_dates: '',
    per_day_times: '',
    checklist: '[]',
  };
}

const LAST_TIMELINE_KEY = 'loom:autopilot:timeline';

/** The timeline used last time, if it still exists; else the first one. */
function initialTimeline(timelines: Calendar[]): number {
  const last = Number(localStorage.getItem(LAST_TIMELINE_KEY));
  return timelines.some(t => t.id === last) ? last : (timelines[0]?.id ?? 1);
}

function formatRange(start: string, end: string): string {
  const s = new Date(start);
  const e = new Date(end);
  return `${s.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} – ${e.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}

export function AutopilotReviewModal({ proposals, overflow, timelines, onApplied }: Props) {
  const { close } = useModal();
  const { push: pushUndo } = useUndo();
  const { addNotification } = useNotifications();
  const [accepted, setAccepted] = useState<Set<number>>(new Set(proposals.map(p => p.task_id)));
  const [applying, setApplying] = useState(false);
  const [calendarId, setCalendarId] = useState(() => initialTimeline(timelines));
  const navigate = useNavigate();
  const tlId = useId();

  function toggle(taskId: number) {
    setAccepted(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId); else next.add(taskId);
      return next;
    });
  }

  async function handleApply() {
    setApplying(true);
    localStorage.setItem(LAST_TIMELINE_KEY, String(calendarId));
    const toCreate = proposals.filter(p => accepted.has(p.task_id)).map(p => blockPayload(p, calendarId));
    const created: { id: number; payload: EventCreate }[] = [];
    try {
      for (const payload of toCreate) {
        const { event } = await createEvent(payload);
        created.push({ id: event.id, payload });
      }
      addNotification({ type: 'success', title: `Added ${created.length} time block${created.length !== 1 ? 's' : ''}`, autoRemoveMs: 4000 });
      onApplied();
      close();
    } catch {
      addNotification({
        type: 'error',
        title: 'Apply failed',
        message: created.length ? `Added ${created.length} of ${toCreate.length}. Undo removes them.` : 'Could not create the events.',
      });
      if (created.length) onApplied();
    } finally {
      setApplying(false);
      // Whatever was created, even before a failure, can be undone and redone.
      if (created.length) {
        let ids = created.map(c => c.id);
        const payloads = created.map(c => c.payload);
        pushUndo({
          label: `Autopilot: create ${created.length} event${created.length !== 1 ? 's' : ''}`,
          undo: async () => { for (const id of ids) await deleteEvent(id); onApplied(); },
          redo: async () => {
            const next: number[] = [];
            for (const p of payloads) next.push((await createEvent(p)).event.id);
            ids = next;
            onApplied();
          },
        });
      }
    }
  }

  const skipped = proposals.length - accepted.size;

  return (
    <ModalShell
      title="Draft week"
      subtitle={proposals.length > 0 ? `${proposals.length} proposal${proposals.length !== 1 ? 's' : ''} · accept the ones you want on the calendar` : undefined}
      size="md"
      onClose={close}
      flush
    >
      {proposals.length === 0 ? (
        <EmptyState
          icon={Icons.zap}
          title="Nothing to schedule"
          description="Add an estimated duration to tasks on the task board and Autopilot will find time for them."
          action={{ label: 'Open task board', icon: Icons.tasks, onClick: () => { close(); navigate('/tasks'); } }}
        />
      ) : (
        <div className={styles.body}>
          <ModalStack>
            <div className={styles.toolbar}>
              <span className={styles.summary}>
                <Badge tone="success" size="sm" dot>{accepted.size} accepted</Badge>
                {skipped > 0 && <Badge tone="neutral" size="sm" dot>{skipped} skipped</Badge>}
              </span>
              <span className={styles.toolbarActions}>
                <Button variant="subtle" size="sm" onClick={() => setAccepted(new Set(proposals.map(p => p.task_id)))}>Accept all</Button>
                <Button variant="subtle" size="sm" onClick={() => setAccepted(new Set())}>Skip all</Button>
              </span>
            </div>

            {timelines.length > 1 && (
              <Field label="Timeline" htmlFor={tlId} hint="New blocks go on this timeline.">
                <Select id={tlId} value={calendarId} onChange={e => setCalendarId(Number(e.target.value))}>
                  {timelines.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </Field>
            )}

            <ul className={styles.list} aria-label="Proposed time blocks">
              {proposals.map(p => {
                const isAccepted = accepted.has(p.task_id);
                return (
                  <li key={p.task_id} className={[styles.item, isAccepted ? styles.itemOn : styles.itemOff].join(' ')}>
                    <Checkbox checked={isAccepted} onChange={() => toggle(p.task_id)} aria-label={`Accept ${p.task_title}`} />
                    <div className={styles.itemText}>
                      <div className={styles.itemTitle}>{p.task_title}</div>
                      <div className={styles.itemWhen}><Icon d={Icons.clock} size={11} /> {formatRange(p.start, p.end)}</div>
                      <div className={styles.itemWhy}>{p.rationale}</div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {overflow.length > 0 && (
              <div className={styles.overflow}>
                <div className={styles.overflowTitle}>
                  <Icon d={Icons.warning} size={13} />
                  Couldn’t fit {overflow.length} task{overflow.length !== 1 ? 's' : ''}
                </div>
                <ul className={styles.overflowList}>
                  {overflow.map(o => (
                    <li key={o.task_id} className={styles.overflowItem}>
                      <span className={styles.overflowTask}>{o.task_title}</span>
                      <span className={styles.overflowReason}>{o.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ModalStack>
        </div>
      )}

      <ModalFooter>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        {proposals.length > 0 && (
          <Button variant="primary" icon={Icons.check} onClick={() => { void handleApply(); }} disabled={accepted.size === 0} loading={applying}>
            Add {accepted.size} to calendar
          </Button>
        )}
      </ModalFooter>
    </ModalShell>
  );
}
