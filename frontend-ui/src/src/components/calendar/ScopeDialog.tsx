import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './ScopeDialog.module.css';
import { Button, Icon, Icons } from '../ui';
import { pushEscapeHandler } from '../../lib/escapeStack';
import type { RecurrenceScope } from './recurrenceEdit';

/**
 * "This event or all events?" for one date of a repeating event.
 *
 * The kit's confirm() answers yes or no; this question has three answers, so
 * the calendar keeps its own dialog until the kit grows one. Same contract as
 * the kit dialog: alertdialog, Esc through the escape stack, Tab stays inside,
 * focus returns to the invoker. Ask it through useScopeDialog.
 */
export interface ScopeAsk {
  title: string;
  description?: string;
  /** Set when "All events" can't apply; the button is disabled and this explains why. */
  allUnavailable?: string;
  /** Red "This event" and "All events" buttons, for deletes. */
  destructive?: boolean;
}

export function ScopeDialog({ ask, onAnswer }: { ask: ScopeAsk; onAnswer: (scope: RecurrenceScope | null) => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [invoker] = useState<HTMLElement | null>(() => document.activeElement as HTMLElement | null);

  useEffect(() => {
    const popEsc = pushEscapeHandler(() => onAnswer(null));
    panelRef.current?.querySelector<HTMLButtonElement>('[data-default]')?.focus();
    return () => {
      popEsc();
      if (invoker && document.contains(invoker)) invoker.focus();
    };
  }, [onAnswer, invoker]);

  function onKey(e: React.KeyboardEvent) {
    if (e.key !== 'Tab') return;
    const all = panelRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [];
    const list = Array.from(all);
    if (!list.length) return;
    const first = list[0]!, last = list[list.length - 1]!;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  const describedBy = [ask.description ? 'loom-scope-desc' : '', ask.allUnavailable ? 'loom-scope-why' : ''].filter(Boolean).join(' ');

  return createPortal(
    <div className={styles.backdrop} onMouseDown={e => { if (e.target === e.currentTarget) onAnswer(null); }}>
      <div
        ref={panelRef}
        className={styles.panel}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="loom-scope-title"
        aria-describedby={describedBy || undefined}
        onKeyDown={onKey}
      >
        <div className={styles.body}>
          <div className={[styles.icon, ask.destructive ? styles.iconDanger : ''].join(' ')} aria-hidden="true">
            <Icon d={Icons.repeat} size={18} />
          </div>
          <div className={styles.text}>
            <h2 id="loom-scope-title" className={styles.title}>{ask.title}</h2>
            {ask.description && <p id="loom-scope-desc" className={styles.desc}>{ask.description}</p>}
            {ask.allUnavailable && <p id="loom-scope-why" className={styles.desc}>{ask.allUnavailable}</p>}
          </div>
        </div>
        <div className={styles.footer}>
          <Button variant="ghost" onClick={() => onAnswer(null)}>Cancel</Button>
          <Button
            variant={ask.destructive ? 'danger' : 'secondary'}
            onClick={() => onAnswer('all')}
            disabled={!!ask.allUnavailable}
          >
            All events
          </Button>
          <Button variant={ask.destructive ? 'danger' : 'primary'} onClick={() => onAnswer('one')} data-default>
            This event
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
