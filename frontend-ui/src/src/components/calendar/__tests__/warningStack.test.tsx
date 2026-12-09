import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { WarningStack } from '../WarningStack';
import { WellnessToast } from '../WellnessToast';
import { at } from './fixtures';

describe('the warnings dock (CA15)', () => {
  it('shows two warnings and folds the rest behind "N more"', () => {
    render(
      <WarningStack>
        <p>one</p>{false}<p>two</p><p>three</p><p>four</p>
      </WarningStack>,
    );
    expect(screen.getByText('one')).toBeInTheDocument();
    expect(screen.getByText('two')).toBeInTheDocument();
    expect(screen.queryByText('three')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '2 more' }));
    expect(screen.getByText('four')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('shows no fold for two or fewer', () => {
    render(<WarningStack><p>one</p><p>two</p></WarningStack>);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('the wellness title names the local day, not a raw ISO date', () => {
    render(<WellnessToast date="2026-12-09" message="Six hours of meetings." />);
    const day = at(2026, 12, 9).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    expect(screen.getByText(`Busy day ahead · ${day}`)).toBeInTheDocument();
  });
});
