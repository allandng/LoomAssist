// "Manage templates" — list saved event templates, apply one into a new
// event (pre-filled editor), edit or rename one, make a new one, or delete it.

import { useEffect, useId, useState } from 'react';
import { ModalShell, ModalFooter } from './ModalShell';
import { useModal } from '../../contexts/ModalContext';
import { useNotifications } from '../../store/notifications';
import { listTemplates, deleteTemplate, listCalendars, createTemplate, updateEventTemplate } from '../../api';
import {
  Button, IconButton, Badge, EmptyState, Skeleton, TLDot, Field, Input, Select, Icons, confirm as confirmDialog,
} from '../ui';
import type { EventTemplate, Calendar } from '../../types';
import styles from './TemplateManagerModal.module.css';

const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LENGTHS = [15, 30, 45, 60, 90, 120, 180];

interface Draft { id: number | 'new'; name: string; title: string; duration: number; calendarId: number }

function TemplateForm({ draft, timelines, saving, onChange, onSave, onCancel }: {
  draft: Draft;
  timelines: Calendar[];
  saving: boolean;
  onChange: (next: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const lengths = LENGTHS.includes(draft.duration) ? LENGTHS : [...LENGTHS, draft.duration].sort((a, b) => a - b);
  return (
    <form className={styles.form} onSubmit={e => { e.preventDefault(); onSave(); }}>
      <div className={styles.formGrid}>
        <Field label="Name" htmlFor={`${id}-name`}>
          <Input id={`${id}-name`} value={draft.name} autoFocus onChange={e => onChange({ ...draft, name: e.target.value })} placeholder="e.g. Weekly standup" />
        </Field>
        <Field label="Event title" htmlFor={`${id}-title`}>
          <Input id={`${id}-title`} value={draft.title} onChange={e => onChange({ ...draft, title: e.target.value })} placeholder="Title of events made from it" />
        </Field>
        <Field label="Length" htmlFor={`${id}-len`}>
          <Select id={`${id}-len`} value={draft.duration} onChange={e => onChange({ ...draft, duration: Number(e.target.value) })}>
            {lengths.map(m => <option key={m} value={m}>{describeDuration(m)}</option>)}
          </Select>
        </Field>
        {timelines.length > 0 && (
          <Field label="Timeline" htmlFor={`${id}-tl`}>
            <Select id={`${id}-tl`} value={draft.calendarId} onChange={e => onChange({ ...draft, calendarId: Number(e.target.value) })}>
              {timelines.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </Field>
        )}
      </div>
      <div className={styles.formActions}>
        <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" size="sm" type="submit" loading={saving} disabled={!draft.name.trim() || !draft.title.trim()}>
          Save template
        </Button>
      </div>
    </form>
  );
}

function describeRecurrence(t: EventTemplate): string | null {
  if (!t.is_recurring) return null;
  const days = (t.recurrence_days ?? '').split(',').map(Number).filter(n => !isNaN(n) && n >= 0 && n <= 6);
  if (days.length === 0) return 'Weekly';
  return `Weekly · ${days.map(d => DOW_SHORT[d]).join(' ')}`;
}

function describeDuration(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

export function TemplateManagerModal({ onSaved }: { onSaved: () => void }) {
  const { close, openEventEditor } = useModal();
  const { addNotification } = useNotifications();
  const [templates, setTemplates] = useState<EventTemplate[] | null>(null);
  const [timelines, setTimelines] = useState<Calendar[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listTemplates(), listCalendars().catch(() => [] as Calendar[])])
      .then(([tpls, cals]) => { if (!cancelled) { setTemplates(tpls); setTimelines(cals); } })
      .catch(() => { if (!cancelled) { setError('Could not load your templates.'); setTemplates([]); } });
    return () => { cancelled = true; };
  }, []);

  const startNew = () => setDraft({ id: 'new', name: '', title: '', duration: 60, calendarId: timelines[0]?.id ?? 0 });
  const startEdit = (t: EventTemplate) => setDraft({
    id: t.id, name: t.name, title: t.title, duration: t.duration_minutes || 60, calendarId: t.calendar_id ?? timelines[0]?.id ?? 0,
  });

  async function saveDraft() {
    if (!draft || !draft.name.trim() || !draft.title.trim()) return;
    const body = { name: draft.name.trim(), title: draft.title.trim(), duration_minutes: draft.duration, calendar_id: draft.calendarId };
    setSaving(true);
    try {
      if (draft.id === 'new') {
        const created = await createTemplate({ ...body, description: '', is_recurring: false, recurrence_days: '' });
        setTemplates(prev => [created, ...(prev ?? [])]);
      } else {
        const updated = await updateEventTemplate(draft.id, body);
        setTemplates(prev => (prev ?? []).map(t => (t.id === updated.id ? updated : t)));
      }
      setDraft(null);
      addNotification({ type: 'success', title: 'Template saved', autoRemoveMs: 2500 });
      onSaved();
    } catch {
      addNotification({ type: 'error', title: 'Could not save template' });
    } finally {
      setSaving(false);
    }
  }

  const form = (d: Draft) => (
    <TemplateForm draft={d} timelines={timelines} saving={saving} onChange={setDraft} onSave={() => { void saveDraft(); }} onCancel={() => setDraft(null)} />
  );

  function apply(t: EventTemplate) {
    // Same accelerator as the calendar sidebar: start at the next quarter hour,
    // carry title / duration / recurrence / timeline into a new event.
    const ms = 15 * 60_000;
    const start = new Date(Math.ceil(new Date().getTime() / ms) * ms);
    const end = new Date(start.getTime() + (t.duration_minutes || 60) * 60_000);
    openEventEditor(null, undefined, undefined, start.toISOString(), end.toISOString(), {
      title: t.title,
      calendarId: t.calendar_id || undefined,
      isRecurring: t.is_recurring,
      recurrenceDays: t.recurrence_days ?? undefined,
      description: t.description || undefined,
    });
  }

  async function remove(t: EventTemplate) {
    const ok = await confirmDialog({
      title: `Delete template "${t.name}"?`,
      description: 'Events already created from it are not affected.',
      destructive: true,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    setBusyId(t.id);
    try {
      await deleteTemplate(t.id);
      setTemplates(prev => (prev ?? []).filter(x => x.id !== t.id));
      addNotification({ type: 'success', title: 'Template deleted', autoRemoveMs: 2500 });
      onSaved();
    } catch {
      addNotification({ type: 'error', title: 'Could not delete template' });
    } finally {
      setBusyId(null);
    }
  }

  const count = templates?.length ?? 0;

  return (
    <ModalShell
      title="Templates"
      subtitle={templates ? `${count} saved template${count === 1 ? '' : 's'}` : undefined}
      size="md"
      onClose={close}
      flush
    >
      {templates === null && (
        <div className={styles.skeletons}>
          {[0, 1, 2].map(i => <Skeleton key={i} height={52} radius={8} />)}
        </div>
      )}

      {templates !== null && error && (
        <div className={styles.errorRow}><Badge tone="error" dot>{error}</Badge></div>
      )}

      {templates !== null && !error && templates.length === 0 && draft?.id !== 'new' && (
        <EmptyState
          icon={Icons.bookmark}
          title="No templates yet"
          description="Make one here, or save any event as a template from its More menu."
          action={{ label: 'New template', icon: Icons.plus, onClick: startNew }}
        />
      )}

      {templates !== null && (templates.length > 0 || draft?.id === 'new') && (
        <ul className={styles.list} aria-label="Event templates">
          {draft?.id === 'new' && <li className={styles.item}>{form(draft)}</li>}
          {templates.map(t => {
            if (draft?.id === t.id) return <li key={t.id} className={styles.item}>{form(draft)}</li>;
            const tl = timelines.find(c => c.id === t.calendar_id);
            const recur = describeRecurrence(t);
            return (
              <li key={t.id} className={styles.item}>
                <div className={styles.itemMain}>
                  <div className={styles.itemName}>
                    {tl && <TLDot color={tl.color} size={8} />}
                    <span className={styles.name}>{t.name}</span>
                  </div>
                  <div className={styles.itemMeta}>
                    <span className={styles.title}>{t.title}</span>
                    <Badge size="sm" icon={Icons.clock}>{describeDuration(t.duration_minutes || 60)}</Badge>
                    {recur && <Badge size="sm" icon={Icons.repeat}>{recur}</Badge>}
                    {tl && <Badge size="sm" color={tl.color} outline>{tl.name}</Badge>}
                  </div>
                </div>
                <div className={styles.itemActions}>
                  <Button size="sm" variant="secondary" icon={Icons.plus} onClick={() => apply(t)}>Apply</Button>
                  <IconButton icon={Icons.pencil} label={`Edit template ${t.name}`} size="sm" disabled={busyId === t.id} onClick={() => startEdit(t)} />
                  <IconButton icon={Icons.trash} label={`Delete template ${t.name}`} size="sm" disabled={busyId === t.id} onClick={() => { void remove(t); }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ModalFooter
        left={templates && templates.length > 0 && !draft
          ? <Button variant="subtle" icon={Icons.plus} onClick={startNew}>New template</Button>
          : undefined}
      >
        <Button variant="ghost" onClick={close}>Close</Button>
      </ModalFooter>
    </ModalShell>
  );
}
