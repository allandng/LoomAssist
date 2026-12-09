import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));

import { QuickPeek } from '../QuickPeek';
import type { Calendar } from '../../../types';
import { at, standup } from './fixtures';

const timelines = [{ id: 1, name: 'Work', description: '', color: '#6366F1' } as Calendar];
const label = (d: Date) => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

describe('QuickPeek shows the date it was opened on (CA2)', () => {
  it('a December standup reads as December, not as the April start of the series', () => {
    const start = at(2026, 12, 9, 9, 0);
    const end = at(2026, 12, 9, 9, 30);
    render(<QuickPeek event={standup} occurrence={{ start, end }} timelines={timelines} anchorX={0} anchorY={0} />);
    expect(screen.getByText(label(start))).toBeInTheDocument();
    expect(screen.queryByText(label(at(2026, 4, 20)))).toBeNull();
    expect(screen.getByText(`${time(start)} – ${time(end)}`)).toBeInTheDocument();
  });

  it('a date with its own per-day time shows that time', () => {
    const start = at(2026, 12, 11, 14, 0);
    const end = at(2026, 12, 11, 15, 0);
    render(<QuickPeek event={standup} occurrence={{ start, end }} timelines={timelines} anchorX={0} anchorY={0} />);
    expect(screen.getByText(`${time(start)} – ${time(end)}`)).toBeInTheDocument();
  });
});
