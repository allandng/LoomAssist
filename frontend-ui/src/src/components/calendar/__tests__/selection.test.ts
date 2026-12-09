import { describe, expect, it } from 'vitest';
import { toFCEvents } from '../../../lib/eventUtils';
import { localDay, occurrencesOf } from '../occurrences';
import { deletePrompt, isSelected, nextSelection } from '../selection';
import { dentist, standup } from './fixtures';

const occ = occurrencesOf([...toFCEvents(standup, []), ...toFCEvents(dentist, [])]);
const on = (day: string, title = 'Standup') => occ.find(o => localDay(o.start) === day && o.event.title === title)!;
const wed = on('2026-12-09');
const thu = on('2026-12-10');
const dentistThu = on('2026-12-10', 'Dentist');

describe('selection is per date (CA5)', () => {
  it('clicking one date of a series selects that date, not the series', () => {
    const sel = nextSelection(new Set(), wed.id, false);
    expect(isSelected(sel, wed)).toBe(true);
    expect(isSelected(sel, thu)).toBe(false);
  });

  it('a modifier click adds or removes one date; a plain click on the only selection clears it', () => {
    let sel = nextSelection(new Set(), wed.id, false);
    sel = nextSelection(sel, thu.id, true);
    expect([isSelected(sel, wed), isSelected(sel, thu)]).toEqual([true, true]);
    sel = nextSelection(sel, wed.id, true);
    expect([isSelected(sel, wed), isSelected(sel, thu)]).toEqual([false, true]);
    expect(nextSelection(sel, thu.id, false).size).toBe(0);
  });
});

describe('delete asks about what it will remove', () => {
  it('one date of a series: this date or every date', () => {
    const p = deletePrompt([wed]);
    expect(p.kind).toBe('scope');
    if (p.kind !== 'scope') return;
    expect(p.ask.title).toBe('Delete "Standup"?');
    expect(p.ask.description).toMatch(/repeats/);
    expect(p.ask.destructive).toBe(true);
  });

  it('several dates: the confirm says the rest of each series stays', () => {
    const p = deletePrompt([wed, thu, dentistThu]);
    expect(p).toMatchObject({ kind: 'confirm', title: 'Delete 3 events?' });
    if (p.kind !== 'confirm') return;
    expect(p.description).toBe('2 are dates of a repeating event. Only those dates go; the rest of each series stays. You can undo from the toast.');
  });

  it('a one-off: a plain confirm', () => {
    expect(deletePrompt([dentistThu])).toEqual({ kind: 'confirm', title: 'Delete "Dentist"?', description: 'You can undo from the toast.' });
  });
});
