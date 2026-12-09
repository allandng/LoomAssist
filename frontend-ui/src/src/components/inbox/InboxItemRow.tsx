import styles from './InboxItemRow.module.css';
import { Badge, Button, Icon, IconButton, Icons, Menu, TLDot } from '../ui';
import type { Calendar, InboxItem } from '../../types';
import { effectiveProposal, type InboxProposal } from './useInbox';
import { formatProposal, relativeTime } from './timeFormat';

export interface InboxItemRowProps {
  item: InboxItem;
  proposal?: InboxProposal;
  proposing?: boolean;
  busy?: boolean;
  /** Dense layout for the quick-capture panel. */
  compact?: boolean;
  onPropose: (item: InboxItem) => void;
  onSchedule: (item: InboxItem) => void;
  /** Open the event editor pre-filled with the proposal so the user can adjust it. */
  onEdit: (item: InboxItem) => void;
  onOpenEvent: (item: InboxItem) => void;
  onArchive: (item: InboxItem) => void;
  /** Bring an archived item back to the open list (page only). */
  onRestore?: (item: InboxItem) => void;
  /** The timeline Schedule writes to, and the choices for it. */
  target?: Calendar | null;
  timelines?: Calendar[];
  onTargetChange?: (timelineId: number) => void;
}

/** One captured thought: text, capture time, proposal / scheduled state and actions. */
export function InboxItemRow({
  item, proposal, proposing, busy, compact, onPropose, onSchedule, onEdit, onOpenEvent, onArchive, onRestore,
  target, timelines = [], onTargetChange,
}: InboxItemRowProps) {
  const p = effectiveProposal(item, proposal);
  const scheduled = item.scheduled_event_id != null;
  const archived = item.archived && !scheduled;
  const showTarget = !scheduled && !archived && !!p.start && !!target && !!onTargetChange;

  return (
    <li className={[styles.row, compact ? styles.compact : '', archived ? styles.archived : ''].join(' ')}>
      <div className={styles.main}>
        <p className={styles.text}>{item.text}</p>
        <div className={styles.meta}>
          <span className={styles.captured}>Captured {relativeTime(item.created_at)}</span>
          {scheduled && <Badge tone="success" size="sm" icon={Icons.checkCircle}>Scheduled</Badge>}
          {!scheduled && p.start && (
            p.source === 'ai' ? (
              <Badge tone="accent" size="sm" icon={Icons.sparkles} title={p.rationale || undefined}>
                Proposed: {formatProposal(p.start)}
              </Badge>
            ) : p.source === 'fallback' ? (
              <Badge tone="neutral" size="sm" icon={Icons.clock}>
                First free slot: {formatProposal(p.start)}
              </Badge>
            ) : (
              <Badge tone="neutral" size="sm" icon={Icons.clock}>
                Proposed: {formatProposal(p.start)}
              </Badge>
            )
          )}
          {showTarget && compact && (
            // Menus layer under the panel (--z-popover < --z-sheet), so the panel
            // names the timeline and the page is where it changes.
            <span className={styles.targetStatic} title={`Schedule writes to ${target.name}. Change it on the Inbox page.`}>
              <TLDot color={target.color} />
              <span className={styles.targetName}>{target.name}</span>
            </span>
          )}
          {showTarget && !compact && (
            <Menu
              items={timelines.map(t => ({
                id: String(t.id),
                label: <span className={styles.targetOption}><TLDot color={t.color} />{t.name}</span>,
                checked: t.id === target.id,
                onSelect: () => onTargetChange(t.id),
              }))}
              trigger={({ toggle, ref, ...aria }) => (
                <button ref={ref} type="button" className={styles.target} onClick={toggle} aria-label={`Schedule to ${target.name}`} {...aria}>
                  <TLDot color={target.color} />
                  <span className={styles.targetName}>{target.name}</span>
                  <Icon d={Icons.chevronDown} size={12} />
                </button>
              )}
            />
          )}
          {archived && <Badge tone="neutral" size="sm" icon={Icons.archive}>Archived</Badge>}
        </div>
        {!scheduled && p.start && p.source === 'fallback' && (
          <p className={styles.rationale}>Local AI is off, so this is the first free slot.</p>
        )}
        {!compact && !scheduled && p.source === 'ai' && p.rationale && (
          <p className={styles.rationale}>{p.rationale}</p>
        )}
      </div>

      <div className={styles.actions}>
        {scheduled ? (
          <Button size="sm" variant="ghost" icon={Icons.calendar} onClick={() => onOpenEvent(item)}>Open event</Button>
        ) : archived ? (
          onRestore && (
            <Button size="sm" variant="ghost" icon={Icons.reset} loading={busy} onClick={() => onRestore(item)}>Restore</Button>
          )
        ) : p.start ? (
          <>
            <Button size="sm" variant="secondary" icon={Icons.check} loading={busy} onClick={() => onSchedule(item)}>Schedule</Button>
            <Button size="sm" variant="ghost" icon={Icons.pencil} onClick={() => onEdit(item)}>Adjust</Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" icon={Icons.sparkles} loading={proposing} onClick={() => onPropose(item)}>
            Propose time
          </Button>
        )}
        {!archived && !scheduled && (
          <IconButton size="sm" icon={Icons.archive} label="Archive" disabled={busy} onClick={() => onArchive(item)} />
        )}
      </div>
    </li>
  );
}
