import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, waitFor, fireEvent } from '@testing-library/react';
import { useMemo } from 'react';

vi.mock('../../../api', () => ({
  listTasks: vi.fn(),
  listCalendars: vi.fn(),
  listEvents: vi.fn(),
  recordPomodoroSession: vi.fn(() => Promise.resolve({})),
  createTask: vi.fn(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
}));
vi.mock('../../../contexts/ModalContext', () => ({ useModal: () => ({ openEventEditor: vi.fn() }) }));
vi.mock('../../../store/notifications', () => ({ useNotifications: () => ({ addNotification: vi.fn() }) }));

import * as api from '../../../api';
import { FocusPage } from '../../../pages/FocusPage';
import { useShortcuts } from '../../../hooks/useShortcuts';
import type { Task } from '../../../types';

function task(over: Partial<Task>): Task {
  return {
    id: 1, event_id: 0, is_complete: false, note: 'Write the report', added_at: '2026-12-01T00:00:00',
    status: 'backlog', priority: 'med', due_date: '', ...over,
  };
}

/** jsdom has no layout: report a width for the board area by hand. */
const observers: Array<(entries: Array<{ contentRect: { width: number } }>) => void> = [];
class FakeResizeObserver {
  constructor(cb: (entries: Array<{ contentRect: { width: number } }>) => void) { observers.push(cb); }
  observe() {}
  disconnect() {}
}
function reportBoardWidth(width: number) {
  act(() => { observers.forEach(cb => cb([{ contentRect: { width } }])); });
}

async function renderLoaded(tasks: Task[] = [task({})]) {
  vi.mocked(api.listTasks).mockResolvedValue(tasks);
  vi.mocked(api.listCalendars).mockResolvedValue([]);
  vi.mocked(api.listEvents).mockResolvedValue([]);
  render(<FocusPage />);
  await waitFor(() => expect(screen.queryByText(/tasks? ·/)).toBeInTheDocument());
}

describe('FocusPage layout', () => {
  beforeEach(() => {
    localStorage.clear();
    observers.length = 0;
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    window.innerWidth = 1600;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('shows the list when three board columns do not fit and no layout was picked', async () => {
    await renderLoaded();
    reportBoardWidth(500);
    expect(screen.getByRole('textbox', { name: 'New task' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add task to Backlog' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'List' })).toBeChecked();
  });

  it('shows the board when the columns fit', async () => {
    await renderLoaded();
    reportBoardWidth(1000);
    expect(screen.getByRole('button', { name: 'Add task to Backlog' })).toBeInTheDocument();
  });

  it('keeps the board the user picked, even when narrow', async () => {
    localStorage.setItem('loom:focus:view', 'kanban');
    await renderLoaded();
    reportBoardWidth(500);
    expect(screen.getByRole('button', { name: 'Add task to Backlog' })).toBeInTheDocument();
  });

  it('starts with the panel collapsed in a narrow window', async () => {
    window.innerWidth = 960;
    await renderLoaded();
    expect(screen.getByRole('button', { name: 'Expand panel' })).toBeInTheDocument();
  });

  it('keeps the panel state the user picked', async () => {
    window.innerWidth = 960;
    localStorage.setItem('loom:panel:focus', '0');
    await renderLoaded();
    expect(screen.getByRole('button', { name: 'Collapse panel' })).toBeInTheDocument();
  });
});

/** The shell's B binding (App.tsx): it tells the open page to toggle its panel. */
function ShellPanelKey() {
  useShortcuts(useMemo(() => [{
    key: 'b',
    handler: () => window.dispatchEvent(new CustomEvent('loom-panel-toggle', { detail: { dest: 'focus' } })),
  }], []));
  return null;
}

describe('FocusPage panel key', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    window.innerWidth = 1600;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('collapses the panel on one press of B and expands it on the next', async () => {
    render(<ShellPanelKey />);
    await renderLoaded();
    expect(screen.getByRole('button', { name: 'Collapse panel' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('button', { name: 'Expand panel' })).toBeInTheDocument();
    expect(localStorage.getItem('loom:panel:focus')).toBe('1');

    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('button', { name: 'Collapse panel' })).toBeInTheDocument();
    expect(localStorage.getItem('loom:panel:focus')).toBe('0');
  });
});

describe('FocusPage remembered task', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    window.innerWidth = 1600;
    localStorage.setItem('loom:focus:activeTaskId', '4');
    localStorage.setItem('loom:focus:activeTaskNote', JSON.stringify('Write the report'));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('keeps the task and its note when the task list fails to load', async () => {
    vi.mocked(api.listTasks).mockRejectedValue(new TypeError('Failed to fetch'));
    vi.mocked(api.listCalendars).mockResolvedValue([]);
    vi.mocked(api.listEvents).mockResolvedValue([]);
    render(<FocusPage />);
    expect(await screen.findByText("Couldn't load tasks")).toBeInTheDocument();

    expect(localStorage.getItem('loom:focus:activeTaskId')).toBe('4');
    expect(localStorage.getItem('loom:focus:activeTaskNote')).toBe(JSON.stringify('Write the report'));
  });

  it('forgets the task when a loaded list no longer has it', async () => {
    await renderLoaded([task({ id: 1 })]);

    expect(localStorage.getItem('loom:focus:activeTaskId')).toBeNull();
    expect(localStorage.getItem('loom:focus:activeTaskNote')).toBeNull();
  });
});

describe('FocusPage filters', () => {
  beforeEach(() => {
    localStorage.clear();
    observers.length = 0;
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    window.innerWidth = 1600;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('explains an empty board when every task is hidden as finished', async () => {
    await renderLoaded([task({ id: 1, is_complete: true, status: 'done' })]);
    fireEvent.click(screen.getByLabelText('Only incomplete'));
    expect(screen.getByText('Everything here is done')).toBeInTheDocument();
    expect(screen.queryByText('Write the report')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show finished tasks' }));
    expect(screen.getByText('Write the report')).toBeInTheDocument();
  });

  it('searches tasks and offers to clear a search that matches nothing', async () => {
    await renderLoaded([task({ id: 1 }), task({ id: 2, note: 'Buy groceries' })]);
    const search = screen.getByRole('textbox', { name: 'Search tasks' });

    fireEvent.change(search, { target: { value: 'report' } });
    expect(screen.getByText('Write the report')).toBeInTheDocument();
    expect(screen.queryByText('Buy groceries')).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(screen.getByText('No tasks match')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search).toHaveValue('');
    expect(screen.getByText('Buy groceries')).toBeInTheDocument();
  });
});

describe('FocusPage full screen', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    window.innerWidth = 1600;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('leaves full screen on Escape', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: /Full screen/ }));
    expect(screen.getByRole('button', { name: /Exit full screen/ })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: /Full screen/ })).toHaveAttribute('aria-pressed', 'false');
  });
});
