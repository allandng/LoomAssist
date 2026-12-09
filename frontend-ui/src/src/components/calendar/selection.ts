import type { Occurrence } from './occurrences';
import type { ScopeAsk } from './ScopeDialog';

export function nextSelection(prev: ReadonlySet<string>, id: string, additive: boolean): Set<string> {
  if (additive) {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }
  return prev.has(id) && prev.size === 1 ? new Set() : new Set([id]);
}

export function isSelected(selection: ReadonlySet<string>, o: Pick<Occurrence, 'id'>): boolean {
  return selection.has(o.id);
}

export type DeletePrompt =
  | { kind: 'scope'; ask: ScopeAsk }
  | { kind: 'confirm'; title: string; description: string };

const UNDO_HINT = 'You can undo from the toast.';
const dayLabel = (d: Date) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

export function deletePrompt(sel: Occurrence[]): DeletePrompt {
  const seriesDates = sel.filter(o => o.event.is_recurring && o.instanceDate).length;
  if (sel.length === 1) {
    const { event, start } = sel[0]!;
    if (seriesDates === 1) {
      return {
        kind: 'scope',
        ask: {
          title: `Delete "${event.title}"?`,
          description: `"${event.title}" repeats. Delete only ${dayLabel(start)}, or every date? ${UNDO_HINT}`,
          destructive: true,
        },
      };
    }
    return { kind: 'confirm', title: `Delete "${event.title}"?`, description: UNDO_HINT };
  }
  const which = seriesDates === sel.length ? 'All' : String(seriesDates);
  return {
    kind: 'confirm',
    title: `Delete ${sel.length} events?`,
    description: seriesDates > 0
      ? `${which} ${seriesDates === 1 ? 'is a date' : 'are dates'} of a repeating event. Only those dates go; the rest of each series stays. ${UNDO_HINT}`
      : UNDO_HINT,
  };
}
