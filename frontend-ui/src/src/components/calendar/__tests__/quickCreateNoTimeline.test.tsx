import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QuickCreatePopover } from '../QuickCreatePopover';
import { at } from './fixtures';

const anchor = { top: 100, left: 100, bottom: 140, right: 200 };

function renderPopover(onNewTimeline = vi.fn(), onDiscard = vi.fn()) {
  render(
    <QuickCreatePopover
      start={at(2026, 12, 9, 10)} end={at(2026, 12, 9, 11)} allDay={false} anchor={anchor}
      timelines={[]} templates={[]} defaultTimelineId={0}
      onSubmit={vi.fn()} onMoreOptions={vi.fn()} onDiscard={onDiscard} onNewTimeline={onNewTimeline}
    />,
  );
  return { onNewTimeline, onDiscard };
}

describe('a grid click with no timelines (CA14)', () => {
  it('offers to create a timeline instead of an event form', () => {
    renderPopover();
    expect(screen.getByText('Create a timeline first')).toBeInTheDocument();
    expect(screen.queryByLabelText('Event title')).toBeNull();
    expect(screen.getByRole('button', { name: 'New timeline' })).toHaveFocus();
  });

  it('New timeline hands off to the timeline editor', () => {
    const { onNewTimeline } = renderPopover();
    fireEvent.click(screen.getByRole('button', { name: 'New timeline' }));
    expect(onNewTimeline).toHaveBeenCalledOnce();
  });

  it('Cancel discards the selection', () => {
    const { onDiscard } = renderPopover();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDiscard).toHaveBeenCalledOnce();
  });
});
