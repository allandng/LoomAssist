import { useState, useCallback, useEffect, useId } from 'react';
import { ModalShell, ModalFooter, ModalStack } from './ModalShell';
import { Button, IconButton, Field, Select, Switch, Checkbox, Badge, Icon, Icons } from '../ui';
import { useModal } from '../../contexts/ModalContext';
import { useUndo } from '../../contexts/UndoContext';
import { useNotifications } from '../../store/notifications';
import { getStudyBlockPreview, confirmStudyBlocks, listAssignments, listEvents, deleteEvent } from '../../api';
import { toNaiveLocalISO } from '../../lib/time';
import type { Event, StudyBlockPreview } from '../../types';
import styles from './StudyBlockModal.module.css';

interface StudyBlockModalProps {
  deadlineEvent: Event;
  subject: string;
  onSaved: () => void;
}

const DURATION_OPTIONS = [30, 60, 90, 120];
// Every hour of the day, labelled in the user's own clock format.
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }),
}));

function formatBlockDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) +
    ' · ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * Creates the blocks and returns the new event ids. The backend answers
 * `{created_count, events}`; the typed client keeps only the count, so read
 * `events` when present and otherwise find the new rows by title and start.
 */
async function createBlocks(blocks: StudyBlockPreview[]): Promise<number[]> {
  const res = await confirmStudyBlocks(blocks) as { created_count: number; events?: Pick<Event, 'id'>[] };
  if (res.events?.length) return res.events.map(e => e.id);
  const key = (title: string, start: string) => {
    try { return `${title}|${toNaiveLocalISO(start)}`; } catch { return `${title}|${start}`; }
  };
  const wanted = new Set(blocks.map(b => key(b.title, b.start_time)));
  const all = await listEvents();
  return all.filter(e => wanted.has(key(e.title, e.start_time))).map(e => e.id);
}

function formatDeadline(ds: string): string {
  const d = new Date(`${ds}T00:00`);
  return isNaN(d.getTime()) ? ds : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

export function StudyBlockModal({ deadlineEvent, subject, onSaved }: StudyBlockModalProps) {
  const { close } = useModal();
  const { push: pushUndo } = useUndo();
  const { addNotification } = useNotifications();
  const ids = useId();

  const [numSessions, setNumSessions]       = useState(5);
  const [sessionDuration, setSessionDuration] = useState(90);
  const [preferredHour, setPreferredHour]   = useState(18);
  const [skipWeekends, setSkipWeekends]     = useState(true);
  const [preview, setPreview]               = useState<StudyBlockPreview[] | null>(null);
  const [selected, setSelected]             = useState<Set<number>>(new Set());
  const [loading, setLoading]               = useState(false);
  const [confirming, setConfirming]         = useState(false);
  const [assignmentId, setAssignmentId]     = useState<number | null>(null);

  const deadlineDate = deadlineEvent.start_time.slice(0, 10);

  useEffect(() => {
    let cancelled = false;
    listAssignments({ event_id: deadlineEvent.id })
      .then(rows => { if (!cancelled && rows.length === 1) setAssignmentId(rows[0].id); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [deadlineEvent.id]);

  const handlePreview = useCallback(async () => {
    setLoading(true);
    try {
      const blocks = await getStudyBlockPreview({
        subject: subject || deadlineEvent.title,
        deadline_date: deadlineDate,
        calendar_id: deadlineEvent.calendar_id,
        num_sessions: numSessions,
        session_duration_minutes: sessionDuration,
        preferred_hour: preferredHour,
        skip_weekends: skipWeekends,
        assignment_id: assignmentId,
      });
      setPreview(blocks);
      setSelected(new Set(blocks.map((_, i) => i)));
    } catch {
      addNotification({ type: 'error', title: 'Preview failed', message: 'Could not generate a preview.', autoRemoveMs: 4000 });
    } finally {
      setLoading(false);
    }
  }, [subject, deadlineEvent, deadlineDate, numSessions, sessionDuration, preferredHour, skipWeekends, assignmentId, addNotification]);

  const toggleBlock = useCallback((idx: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx); else next.add(idx);
      return next;
    });
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!preview) return;
    const toCreate = preview.filter((_, i) => selected.has(i));
    if (toCreate.length === 0) { close(); return; }

    setConfirming(true);
    try {
      let ids = await createBlocks(toCreate);
      onSaved();
      const count = toCreate.length;
      const label = `${count} study block${count !== 1 ? 's' : ''}`;

      // Only an entry that can really be undone goes on the stack.
      if (ids.length > 0) {
        pushUndo({
          label: `Add ${label}`,
          undo: async () => { for (const id of ids) await deleteEvent(id); onSaved(); },
          redo: async () => { ids = await createBlocks(toCreate); onSaved(); },
        });
      }

      addNotification({ type: 'success', title: `${label} scheduled`, autoRemoveMs: 3000 });
      close();
    } catch {
      addNotification({ type: 'error', title: 'Failed to schedule', message: 'Could not create the study blocks.', autoRemoveMs: 4000 });
    } finally {
      setConfirming(false);
    }
  }, [preview, selected, onSaved, pushUndo, addNotification, close]);

  const selectedCount = selected.size;

  return (
    <ModalShell
      title="Plan study sessions"
      subtitle={`${subject || deadlineEvent.title} · due ${formatDeadline(deadlineDate)}`}
      size="md"
      onClose={close}
    >
      <ModalStack>
        <p className={styles.lede}>
          Spaces sessions out before the deadline and drops them into free time on your calendar.
        </p>

        <div className={styles.settings}>
          <Field label="Sessions">
            <div className={styles.stepper} role="group" aria-label="Number of sessions">
              <IconButton icon={Icons.minus} label="Fewer sessions" variant="ghost" size="sm" onClick={() => setNumSessions(n => Math.max(2, n - 1))} disabled={numSessions <= 2} />
              <span className={styles.stepperValue} aria-live="polite">{numSessions}</span>
              <IconButton icon={Icons.plus} label="More sessions" variant="ghost" size="sm" onClick={() => setNumSessions(n => Math.min(8, n + 1))} disabled={numSessions >= 8} />
            </div>
          </Field>

          <Field label="Length" htmlFor={`${ids}-dur`}>
            <Select id={`${ids}-dur`} value={sessionDuration} onChange={e => setSessionDuration(Number(e.target.value))}>
              {DURATION_OPTIONS.map(m => <option key={m} value={m}>{m} min</option>)}
            </Select>
          </Field>

          <Field label="Preferred start" htmlFor={`${ids}-hour`}>
            <Select id={`${ids}-hour`} value={preferredHour} onChange={e => setPreferredHour(Number(e.target.value))}>
              {HOUR_OPTIONS.map(h => <option key={h.value} value={h.value}>{h.label}</option>)}
            </Select>
          </Field>

          <div className={styles.switchCell}>
            <Switch checked={skipWeekends} onChange={setSkipWeekends} label="Skip weekends" />
          </div>
        </div>

        <div>
          <Button variant="secondary" icon={preview ? Icons.refresh : Icons.sparkles} onClick={() => { void handlePreview(); }} loading={loading}>
            {preview ? 'Refresh preview' : 'Preview sessions'}
          </Button>
        </div>

        {preview && (
          preview.length === 0 ? (
            <div className={styles.emptyMsg}>
              <Icon d={Icons.alertCircle} size={14} />
              No sessions fit before the deadline with these settings. Try fewer or shorter sessions.
            </div>
          ) : (
            <div className={styles.previewList} role="list" aria-label="Proposed sessions">
              {preview.map((block, i) => {
                const on = selected.has(i);
                return (
                  <div key={i} role="listitem" className={[styles.blockRow, on ? '' : styles.blockOff].join(' ')}>
                    <Checkbox round checked={on} onChange={() => toggleBlock(i)} aria-label={`Include ${block.title}`} />
                    <span className={styles.blockDate}>{formatBlockDate(block.start_time)}</span>
                    <span className={styles.blockTitle}>{block.title}</span>
                    <Badge size="sm">{sessionDuration} min</Badge>
                  </div>
                );
              })}
            </div>
          )
        )}
      </ModalStack>

      <ModalFooter left={<Button variant="subtle" onClick={close}>Skip for now</Button>}>
        {preview && preview.length > 0 && (
          <Button variant="primary" icon={Icons.calendar} onClick={() => { void handleConfirm(); }} disabled={selectedCount === 0} loading={confirming}>
            Schedule {selectedCount} session{selectedCount !== 1 ? 's' : ''}
          </Button>
        )}
      </ModalFooter>
    </ModalShell>
  );
}
