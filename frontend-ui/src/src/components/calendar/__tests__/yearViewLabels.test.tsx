import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { YearView } from '../YearView';
import { toFCEvents } from '../../../lib/eventUtils';
import { occurrencesOf } from '../occurrences';
import { at, dentist, standup } from './fixtures';

const occ = occurrencesOf([...toFCEvents(standup, []), ...toFCEvents(dentist, [])]);
const long = (d: Date) => d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

describe('year view day buttons have a full name (CA18)', () => {
  it('names the date and the event count, not just "10"', () => {
    render(<YearView occurrences={occ} year={2026} onYearChange={vi.fn()} onDayClick={vi.fn()} onMonthClick={vi.fn()} onOccurrenceClick={vi.fn()} />);
    expect(screen.getByRole('button', { name: `${long(at(2026, 12, 10))}, 2 events` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `${long(at(2026, 12, 12))}, no events` })).toBeInTheDocument();
  });
});
