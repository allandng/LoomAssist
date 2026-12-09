import { describe, expect, it } from 'vitest';
import { toFCEvents } from '../../../lib/eventUtils';
import { occurrencesOf } from '../occurrences';
import { templateWeek, weekTemplateBlocks } from '../weekTemplate';
import { at, dentist, standup } from './fixtures';

const occ = occurrencesOf([...toFCEvents(standup, []), ...toFCEvents(dentist, [])]);

describe('"Save this week as a template" takes the week on screen (CA12)', () => {
  it('in week view, the visible Sunday-to-Saturday week, Thursday\'s dentist included', () => {
    const week = templateWeek({ type: 'timeGridWeek', activeStart: at(2026, 12, 6), activeEnd: at(2026, 12, 13) }, at(2026, 12, 9));
    const blocks = weekTemplateBlocks(occ, week);
    expect(blocks.filter(b => b.title === 'Standup').map(b => b.day_of_week)).toEqual([1, 2, 3, 4, 5]);
    expect(blocks.find(b => b.title === 'Dentist')).toMatchObject({ day_of_week: 4, start_time: '15:00', end_time: '16:00' });
  });

  it('in month view, the Monday-to-Sunday week of the current date', () => {
    const week = templateWeek({ type: 'dayGridMonth', activeStart: at(2026, 11, 29), activeEnd: at(2027, 1, 10) }, at(2026, 12, 10));
    expect([week.start, week.end]).toEqual([at(2026, 12, 7), at(2026, 12, 14)]);
  });
});
