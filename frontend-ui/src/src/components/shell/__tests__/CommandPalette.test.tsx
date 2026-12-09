// The palette's "Weekly review" opens the same week as Home's "Last week":
// the last week that has fully ended, on any weekday.

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({
  getCachedWeeklyReview: vi.fn(async () => ({ markdown: 'review' })),
  generateWeeklyReview: vi.fn(),
}));
const openWeeklyReview = vi.hoisted(() => vi.fn());

vi.mock('../../../api', () => ({
  listEvents: vi.fn(async () => []),
  listTasks: vi.fn(async () => []),
  listCalendars: vi.fn(async () => []),
  runAllSync: vi.fn(async () => {}),
  getCachedWeeklyReview: api.getCachedWeeklyReview,
  generateWeeklyReview: api.generateWeeklyReview,
}));
vi.mock('../../../contexts/ModalContext', () => ({
  useModal: () => ({ openEventEditor: vi.fn(), openTimelineEditor: vi.fn(), openSyllabus: vi.fn(), openWeeklyReview, openTemplateManager: vi.fn() }),
}));
vi.mock('../../../contexts/CalendarNavContext', () => ({ useCalendarNav: () => ({ setView: vi.fn(), goToday: vi.fn() }) }));
vi.mock('../../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import { CommandPalette } from '../../CommandPalette';
import styles from '../../CommandPalette.module.css';
import { readSource } from '../../../styles/__tests__/themeCascade';

// jsdom has no layout, so no scrollIntoView for the active row.
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => { vi.useRealTimers(); });

describe('CommandPalette weekly review', () => {
  it('asks for the last full week on a Wednesday', async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 9, 10, 0), toFake: ['Date'] });
    render(<MemoryRouter><CommandPalette open onClose={() => {}} /></MemoryRouter>);
    fireEvent.change(screen.getByRole('combobox', { name: 'Command or search' }), { target: { value: 'Weekly review' } });
    fireEvent.click(screen.getByRole('option', { name: /Weekly review/ }));
    await act(async () => { await Promise.resolve(); });
    expect(api.getCachedWeeklyReview).toHaveBeenCalledWith(new Date(2026, 10, 30).toISOString());
  });
});

// jsdom has no layout, so this reads the palette's stylesheet the way the
// browser would for the message: overflow-wrap is inherited from the nearest
// palette element that declares it.
describe('CommandPalette no-match message', () => {
  const css = readSource('../../CommandPalette.module.css', import.meta.url).replace(/\/\*[\s\S]*?\*\//g, '');
  // Single-class rules only: `.name { ... }`. The module's class map is a proxy, so look classes up by name.
  const rules = [...css.matchAll(/^\.(\w+)\s*\{([^}]*)\}/gm)].map(([, key, body]) => ({ cls: styles[key], body }));

  function inherited(el: Element, prop: string): string | undefined {
    for (let e: Element | null = el; e; e = e.parentElement) {
      for (const { cls, body } of rules) {
        const value = e.classList.contains(cls) ? new RegExp(`(?:^|;)\\s*${prop}:\\s*([^;]+)`).exec(body)?.[1] : undefined;
        if (value) return value.trim();
      }
    }
    return undefined;
  }

  it('breaks a long unbroken query inside the palette', async () => {
    render(<MemoryRouter><CommandPalette open onClose={() => {}} /></MemoryRouter>);
    await act(async () => { await Promise.resolve(); });
    const query = 'z'.repeat(200);
    fireEvent.change(screen.getByRole('combobox', { name: 'Command or search' }), { target: { value: query } });

    const message = screen.getByText(`No matches for “${query}”`);
    expect(inherited(message, 'overflow-wrap')).toBe('anywhere');
  });
});
