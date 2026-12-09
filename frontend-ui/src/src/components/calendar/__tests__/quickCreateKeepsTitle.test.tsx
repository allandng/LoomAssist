import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QuickCreatePopover } from '../QuickCreatePopover';
import type { Calendar } from '../../../types';
import { at } from './fixtures';

const anchor = { top: 100, left: 100, bottom: 140, right: 200 };
const work = { id: 1, name: 'Work', color: '#6366f1', description: '' } as Calendar;

function props(over: Partial<Parameters<typeof QuickCreatePopover>[0]> = {}) {
  return {
    start: at(2026, 12, 9, 10), end: at(2026, 12, 9, 11), allDay: false, anchor,
    timelines: [work], templates: [], defaultTimelineId: 1,
    onSubmit: vi.fn(), onMoreOptions: vi.fn(), onDiscard: vi.fn(), onNewTimeline: vi.fn(),
    ...over,
  };
}

describe('quick create keeps a typed title (CA19)', () => {
  it('a stray click outside does not throw away a typed title', () => {
    const p = props();
    render(<QuickCreatePopover {...p} />);
    fireEvent.change(screen.getByLabelText('Event title'), { target: { value: 'Lab report' } });
    fireEvent.mouseDown(document.body);
    expect(p.onDiscard).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Event title')).toHaveValue('Lab report');
  });

  it('with no title, a click outside still dismisses', () => {
    const p = props();
    render(<QuickCreatePopover {...p} />);
    fireEvent.mouseDown(document.body);
    expect(p.onDiscard).toHaveBeenCalledOnce();
  });

  it('a new selection while the card stays open takes the new end time', () => {
    const p = props();
    const { rerender } = render(<QuickCreatePopover {...p} />);
    fireEvent.change(screen.getByLabelText('Event title'), { target: { value: 'Lab report' } });
    rerender(<QuickCreatePopover {...p} start={at(2026, 12, 9, 14)} end={at(2026, 12, 9, 16)} />);
    fireEvent.click(screen.getByRole('button', { name: /Create/ }));
    expect(p.onSubmit).toHaveBeenCalledWith('Lab report', 1, at(2026, 12, 9, 16));
  });
});
