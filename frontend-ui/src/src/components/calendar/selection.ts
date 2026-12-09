/**
 * Calendar selection, one entry per date shown on the grid.
 *
 * Ids are FullCalendar ids ("12" for a one-off, "12_2026-12-07" for a date of a
 * series), so selecting one standup selects that standup, and Delete or Snooze
 * act on that date rather than on the whole series.
 */
import type { Occurrence } from './occurrences';
import type { ScopeAsk } from './ScopeDialog';

/** Selection after a click. `additive` is a Shift, Cmd or Ctrl click. */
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

/**
 * What to ask before deleting the selected dates. One date of a series asks
 * this date or every date; anything else is a confirm that names what goes.
 */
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
