import { describe, expect, it } from 'vitest';
import { deadlineChip } from '../deadlineChip';
import { at } from './fixtures';

const now = at(2026, 12, 9, 12);

describe('countdown chips only on deadline-like events (CA11)', () => {
  it('a meeting gets no chip, however close', () => {
    expect(deadlineChip('Team sync', at(2026, 12, 9, 15), now, 3)).toBeNull();
  });

  it('a deadline two days out gets a neutral chip', () => {
    expect(deadlineChip('CS107 pset 4 due', at(2026, 12, 11, 12), now, 3)).toEqual({ label: '2d', urgent: false });
  });

  it('exactly one day out is still neutral; under 24 hours turns urgent', () => {
    expect(deadlineChip('Physics midterm', at(2026, 12, 10, 12), now, 3)).toEqual({ label: '1d', urgent: false });
    expect(deadlineChip('Physics midterm', at(2026, 12, 10, 9), now, 3)).toEqual({ label: '21h', urgent: true });
  });

  it('past the threshold or already started: no chip', () => {
    expect(deadlineChip('Final exam', at(2026, 12, 20), now, 3)).toBeNull();
    expect(deadlineChip('Final exam', at(2026, 12, 9, 11), now, 3)).toBeNull();
  });
});
