// Jump to date reads a typed YYYY-MM-DD itself and hands any other text to
// the natural-language parser. Text that names no real date is refused in
// the dialog, and the calendar stays where it is.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../../api', () => ({ parseDateTime: vi.fn() }));

import * as api from '../../../api';
import { JumpToDate } from '../JumpToDate';

function open() {
  const onPick = vi.fn();
  render(<JumpToDate onPick={onPick} onClose={() => {}} />);
  return onPick;
}

async function submit(text: string) {
  const field = screen.getByRole('textbox', { name: 'Date' });
  fireEvent.change(field, { target: { value: text } });
  fireEvent.keyDown(field, { key: 'Enter' });
  await act(async () => {});
}

beforeEach(() => {
  vi.mocked(api.parseDateTime).mockReset();
  // The parser is down, as in the edge run (POST /parse/datetime answers 500).
  vi.mocked(api.parseDateTime).mockRejectedValue(new Error('POST /parse/datetime → 500'));
});

describe('JumpToDate', () => {
  it('goes to a typed YYYY-MM-DD date', async () => {
    const onPick = open();
    await submit('2026-02-28');
    expect(onPick).toHaveBeenCalledWith(new Date(2026, 1, 28));
  });

  it('refuses a day the month does not have', async () => {
    const onPick = open();
    await submit('2026-02-30');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('refuses a bare number the parser cannot read', async () => {
    const onPick = open();
    await submit('7');
    expect(api.parseDateTime).toHaveBeenCalledWith('7');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('goes where the parser reads other text', async () => {
    vi.mocked(api.parseDateTime).mockResolvedValue({ iso: '2026-08-12T00:00:00', display: 'Wed Aug 12' });
    const onPick = open();
    await submit('Aug 12');
    expect(onPick).toHaveBeenCalledWith(new Date(2026, 7, 12));
  });
});
