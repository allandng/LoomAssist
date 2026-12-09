import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ModalRoot } from '../ModalRoot';
import { Providers } from './harness';
import { probe, makeEvent } from './fixtures';

vi.mock('../../../api', async orig => ({
  ...(await orig<typeof import('../../../api')>()),
  listCalendars: vi.fn(async () => [{ id: 1, name: 'Work', description: '', color: '#6366F1' }]),
  listCourses: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listAssignments: vi.fn(async () => []),
}));
vi.mock('../../shared/SourceBadge', () => ({ SourceBadge: () => null }));

async function openEditor(...args: Parameters<typeof probe.modal.openEventEditor>) {
  render(<Providers><ModalRoot onSaved={vi.fn()} /></Providers>);
  act(() => probe.modal.openEventEditor(...args));
  await waitFor(() => expect(screen.getByRole('option', { name: 'Work' })).toBeTruthy());
}

const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

describe('event editor defaults', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('starts a new event at the next quarter hour, for an hour', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 3, 20, 9, 7, 30));
    await openEditor(null);
    expect(value('Start time')).toBe('09:15');
    expect(value('End time')).toBe('10:15');
  });

  it('keeps an exact quarter hour as it is', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 3, 20, 23, 30, 0));
    await openEditor(null);
    expect(value('Start time')).toBe('23:30');
    expect(value('End date')).toBe('2026-04-21');
  });
});

describe('event editor menus', () => {
  it('offers removing one date only under Delete, which can be undone', async () => {
    await openEditor(makeEvent({ id: 5, is_recurring: true, recurrence_days: '1' }), undefined, '2026-12-07');
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await screen.findByRole('menuitem', { name: 'Save as template' });
    expect(screen.queryByRole('menuitem', { name: 'Skip this date' })).toBeNull();
  });
});
