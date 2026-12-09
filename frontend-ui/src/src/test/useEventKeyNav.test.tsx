// Keyboard move-mode hands the finished move to the page, which runs it the
// way a drag runs: through the scope question and planOccurrenceChange. The
// hook never writes the row itself, because for a repeating event that
// rewrites every date.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import type FullCalendar from '@fullcalendar/react';

vi.mock('../api', () => ({ updateEvent: vi.fn(async () => ({})) }));
vi.mock('../contexts/ModalContext', () => ({ useModal: () => ({ openEventEditor: vi.fn() }) }));

import { updateEvent } from '../api';
import { useEventKeyNav, type KeyMove } from '../hooks/useEventKeyNav';
import { subscribeAnnounce } from '../lib/announce';
import { at, standup } from '../components/calendar/__tests__/fixtures';

// The date as FullCalendar holds it: the hook reads the row and times from here.
const monday = {
  start: at(2026, 12, 7, 9), end: at(2026, 12, 7, 9, 30),
  extendedProps: { event: standup, instanceDate: '2026-12-07' },
};
const fakeApi = {
  getEventById: (id: string) => (id === '1_2026-12-07' ? monday : null),
  addEvent: () => ({}), gotoDate: () => {},
};
const calRef = { current: { getApi: () => fakeApi } as unknown as FullCalendar };

let onCommitMove: ReturnType<typeof vi.fn<(m: KeyMove) => Promise<boolean>>>;
let said: string[];
let stopListening: () => void;

function Harness() {
  const { registerEl } = useEventKeyNav({ active: true, calRef, onSelect: () => {}, onOpenPeek: () => {}, onCommitMove });
  const pill = document.createElement('div');
  pill.scrollIntoView = () => {};
  document.body.appendChild(pill);
  registerEl('1_2026-12-07', pill);
  return null;
}

function press(key: string, mod = false) {
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: mod, bubbles: true })); });
}

beforeEach(() => {
  onCommitMove = vi.fn(async () => true);
  said = [];
  stopListening = subscribeAnnounce(msg => said.push(msg));
  render(<Harness />);
  act(() => { window.dispatchEvent(new CustomEvent('loom-event-nav', { detail: { dir: 'next' } })); });
});
afterEach(() => { stopListening(); document.body.innerHTML = ''; vi.mocked(updateEvent).mockClear(); });

describe('keyboard move of a date of a repeating event', () => {
  it('hands the date, its old times and its new times to the page', async () => {
    press('ArrowRight', true);
    press('ArrowDown', true);
    await act(async () => press('Enter'));

    expect(onCommitMove).toHaveBeenCalledWith({
      ev: standup, instanceDate: '2026-12-07',
      oldStart: at(2026, 12, 7, 9), oldEnd: at(2026, 12, 7, 9, 30),
      newStart: at(2026, 12, 8, 9, 15), newEnd: at(2026, 12, 8, 9, 45),
    });
    expect(updateEvent).not.toHaveBeenCalled();
  });

  it('says the date is unchanged when the page writes nothing', async () => {
    onCommitMove.mockResolvedValueOnce(false);
    press('ArrowRight', true);
    await act(async () => press('Enter'));
    expect(said.at(-1)).toBe(`Move cancelled. ${standup.title} unchanged.`);
  });

  it('commits nothing when Escape cancels the move', async () => {
    press('ArrowRight', true);
    press('Escape');
    await act(async () => press('Enter'));
    expect(onCommitMove).not.toHaveBeenCalled();
  });
});
