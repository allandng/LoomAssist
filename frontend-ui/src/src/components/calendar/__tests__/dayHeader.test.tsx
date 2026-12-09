import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DayHeader } from '../DayHeader';
import { at } from './fixtures';

const monDec7 = at(2026, 12, 7);
const longLabel = monDec7.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

describe('agenda day headers read as one row (CA9)', () => {
  it('shows "Mon, Dec 7" as a single label, not the weekday stacked over a lone 7', () => {
    const { container } = render(<DayHeader viewType="listWeek" dow={1} date={monDec7} isToday={false} text="" />);
    expect(container).toHaveTextContent(new RegExp(`^${longLabel}$`));
    expect(screen.getByText(longLabel)).toBeInTheDocument();
  });

  it('marks today with a Today badge', () => {
    render(<DayHeader viewType="listWeek" dow={1} date={monDec7} isToday text="" />);
    expect(screen.getByText('Today')).toBeInTheDocument();
  });

  it('week columns keep the weekday over the day number', () => {
    const { container } = render(<DayHeader viewType="timeGridWeek" dow={1} date={monDec7} isToday={false} text="" />);
    expect(container.querySelectorAll('span')).toHaveLength(2);
  });
});
