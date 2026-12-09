import { describe, it, expect, vi } from 'vitest';
import type { Task, Event, Calendar } from '../../../types';
import {
  describeDue, formatEstimate, groupTasks, isOverdue, matchesSearch, matchesShow, parseISODate,
  startOfWeek, taskColor, taskTimeline, taskTitle,
} from '../taskUtils';

/** Wednesday 9 December 2026. */
const TODAY = '2026-12-09';

function task(over: Partial<Task> = {}): Task {
  return {
    id: 1, event_id: 0, is_complete: false, note: 'Do thing', added_at: '2026-12-01T00:00:00',
    status: 'backlog', priority: 'med', due_date: '', ...over,
  };
}

function event(id: number, calendar_id: number, title = `Event ${id}`): Event {
  return {
    id, title, start_time: '2026-12-09T09:00:00', end_time: '2026-12-09T10:00:00', calendar_id,
    is_recurring: false, recurrence_days: '', recurrence_end: '', description: '', unique_description: '',
    reminder_minutes: 0, external_uid: '', timezone: 'local', is_all_day: false, skipped_dates: '',
    per_day_times: '', checklist: '',
  };
}

const school: Calendar = { id: 10, name: 'School', description: '', color: '#6366F1' };
const work: Calendar = { id: 20, name: 'Work', description: '', color: '#10B981' };
const timelines = [school, work];

/** The date as the user's locale writes it in due labels. */
function fmt(ymd: string, options: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], options);
}
const dateName = (ymd: string) => fmt(ymd, { month: 'short', day: 'numeric' });
const dayName = (ymd: string) => fmt(ymd, { weekday: 'short' });

describe('dates', () => {
  it('starts the week at Monday midnight', () => {
    expect(startOfWeek(new Date(2026, 11, 9, 15, 30, 45, 500))).toEqual(new Date(2026, 11, 7, 0, 0, 0, 0));
  });

  it('parses only a date at the start of the text', () => {
    expect(parseISODate('2026-12-09T10:00:00')).toEqual(new Date(2026, 11, 9));
    expect(parseISODate('due 2026-12-09')).toBeNull();
  });
});

describe('task accessors', () => {
  it('names a task by its trimmed note', () => {
    expect(taskTitle(task({ note: '  Read chapter 4  ' }))).toBe('Read chapter 4');
  });

  it('names a task with a blank or missing note by its id', () => {
    expect(taskTitle(task({ id: 3, note: '   ' }))).toBe('Task #3');
    expect(taskTitle(task({ id: 4, note: null as unknown as string }))).toBe('Task #4');
  });

  it('finds the timeline of the event behind a task', () => {
    const t = task({ event_id: 5 });
    expect(taskTimeline(t, [event(4, 10), event(5, 20)], timelines)).toBe(work);
    expect(taskColor(t, [event(4, 10), event(5, 20)], timelines)).toBe('#10B981');
  });

  it('gives no timeline and no colour to a task without an event', () => {
    expect(taskTimeline(task({ event_id: 0 }), [event(5, 20)], timelines)).toBeNull();
    expect(taskColor(task({ event_id: 0 }), [event(5, 20)], timelines)).toBeNull();
  });

  it('gives no colour when the event points at a missing timeline', () => {
    expect(taskColor(task({ event_id: 5 }), [event(5, 99)], timelines)).toBeNull();
  });
});

describe('isOverdue', () => {
  it.each<[string, Partial<Task>, boolean]>([
    ['an open task due yesterday', { due_date: '2026-12-08' }, true],
    ['an open task due today', { due_date: TODAY }, false],
    ['an open task due tomorrow', { due_date: '2026-12-10' }, false],
    ['an open task without a due date', { due_date: '' }, false],
    ['a completed task due yesterday', { due_date: '2026-12-08', is_complete: true }, false],
  ])('is %s overdue: %s', (_label, over, expected) => {
    expect(isOverdue(task(over), TODAY)).toBe(expected);
  });
});

describe('describeDue', () => {
  it('names yesterday and gives its date', () => {
    expect(describeDue('2026-12-08', TODAY)).toEqual({
      label: 'Yesterday', long: `Due yesterday (${dateName('2026-12-08')})`, tone: 'overdue', diffDays: -1,
    });
  });

  it('counts days ago for older dates', () => {
    expect(describeDue('2026-12-06', TODAY)).toEqual({
      label: '3 days ago', long: `Due 3 days ago (${dateName('2026-12-06')})`, tone: 'overdue', diffDays: -3,
    });
  });

  it('says today and tomorrow in full', () => {
    expect(describeDue(TODAY, TODAY)).toEqual({ label: 'Today', long: 'Due today', tone: 'today', diffDays: 0 });
    expect(describeDue('2026-12-10', TODAY)).toEqual({ label: 'Tomorrow', long: 'Due tomorrow', tone: 'soon', diffDays: 1 });
  });

  it.each<[string, number]>([
    ['2026-12-11', 2],
    ['2026-12-15', 6],
  ])('names the weekday for %s, within the week', (due, diff) => {
    expect(describeDue(due, TODAY)).toEqual({
      label: dayName(due), long: `Due ${dayName(due)} (${dateName(due)})`, tone: 'soon', diffDays: diff,
    });
  });

  it('gives the date from a week out', () => {
    expect(describeDue('2026-12-16', TODAY)).toEqual({
      label: dateName('2026-12-16'), long: `Due ${dateName('2026-12-16')}`, tone: 'later', diffDays: 7,
    });
  });

  it('writes the weekday and the date in words, not digits', () => {
    expect(describeDue('2026-12-11', TODAY)?.label).not.toMatch(/\d/);
    expect(describeDue('2026-12-16', TODAY)?.label).not.toMatch(/2026/);
  });
});

describe('formatEstimate', () => {
  it.each<[number | null | undefined, string | null]>([
    [null, null],
    [undefined, null],
    [0, null],
    [-5, null],
    [1, '1m'],
    [59, '59m'],
    [60, '1h'],
    [61, '1h 1m'],
    [90, '1h 30m'],
    [120, '2h'],
    [135, '2h 15m'],
  ])('writes %s minutes as %s', (minutes, expected) => {
    expect(formatEstimate(minutes)).toBe(expected);
  });
});

describe('matchesShow', () => {
  const open = task({ due_date: '2026-12-08' });
  const done = task({ due_date: '2026-12-08', is_complete: true });

  it('keeps only completed tasks for "completed"', () => {
    expect(matchesShow(done, 'completed', TODAY)).toBe(true);
    expect(matchesShow(open, 'completed', TODAY)).toBe(false);
  });

  it('keeps every task for "all"', () => {
    expect(matchesShow(open, 'all', TODAY)).toBe(true);
    expect(matchesShow(done, 'all', TODAY)).toBe(true);
  });
});

describe('matchesSearch', () => {
  it('ignores spaces around the query', () => {
    expect(matchesSearch(task({ note: 'Lab report' }), null, '  lab  ')).toBe(true);
  });

  it('matches the event title regardless of case', () => {
    expect(matchesSearch(task({ note: 'Study' }), event(5, 10, 'Midterm Review'), 'midterm')).toBe(true);
  });

  it('matches only the title when the task has no event', () => {
    expect(matchesSearch(task({ note: 'Study' }), null, 'r')).toBe(false);
    expect(matchesSearch(task({ note: 'Study' }), null, 'here')).toBe(false);
  });
});

/** A fresh load, so the label and colour tables are built in the test rather than once per file. */
async function freshGroupTasks(): Promise<typeof groupTasks> {
  vi.resetModules();
  return (await import('../taskUtils')).groupTasks;
}

describe('priority badges', () => {
  it('tone high priority as an error, medium as a warning and low as neutral', async () => {
    vi.resetModules();
    const { PRIORITY_TONE } = await import('../taskUtils');
    expect(PRIORITY_TONE).toEqual({ high: 'error', med: 'warning', low: 'neutral' });
  });
});

describe('groupTasks', () => {
  it('groups by status with labels, colours and a status preset', async () => {
    const groupTasks = await freshGroupTasks();
    const tasks = [task({ id: 1, status: 'doing' }), task({ id: 2, status: 'backlog' }), task({ id: 3, status: 'done' })];
    expect(groupTasks(tasks, 'status', [], [], TODAY)).toEqual([
      { id: 'backlog', label: 'Backlog', color: 'var(--text-dim)', tasks: [tasks[1]], preset: { status: 'backlog' } },
      { id: 'doing', label: 'In progress', color: 'var(--accent)', tasks: [tasks[0]], preset: { status: 'doing' } },
      { id: 'done', label: 'Done', color: 'var(--success)', tasks: [tasks[2]], preset: { status: 'done' } },
    ]);
  });

  it('groups by priority with labels, colours and a priority preset', async () => {
    const groupTasks = await freshGroupTasks();
    const tasks = [task({ id: 1, priority: 'low' }), task({ id: 2, priority: 'high' }), task({ id: 3, priority: 'high' })];
    expect(groupTasks(tasks, 'priority', [], [], TODAY)).toEqual([
      { id: 'high', label: 'High', color: 'var(--error)', tasks: [tasks[1], tasks[2]], preset: { priority: 'high' } },
      { id: 'med', label: 'Medium', color: 'var(--warning)', tasks: [], preset: { priority: 'med' } },
      { id: 'low', label: 'Low', color: 'var(--text-dim)', tasks: [tasks[0]], preset: { priority: 'low' } },
    ]);
  });

  it('groups by due date with labels, colours and date presets', () => {
    const tasks = [
      task({ id: 1, due_date: '2026-12-08' }),
      task({ id: 2, due_date: TODAY }),
      task({ id: 3, due_date: '2026-12-10' }),
      task({ id: 4, due_date: '2026-12-15' }),
      task({ id: 5, due_date: '2026-12-16' }),
      task({ id: 6, due_date: '' }),
      task({ id: 7, due_date: 'someday' }),
    ];
    expect(groupTasks(tasks, 'due', [], [], TODAY)).toEqual([
      { id: 'overdue', label: 'Overdue', color: 'var(--error)', preset: {}, tasks: [tasks[0]] },
      { id: 'today', label: 'Today', color: 'var(--warning)', preset: { due_date: TODAY }, tasks: [tasks[1]] },
      { id: 'tomorrow', label: 'Tomorrow', color: 'var(--accent)', preset: { due_date: '2026-12-10' }, tasks: [tasks[2]] },
      { id: 'week', label: 'This week', color: 'var(--info)', preset: {}, tasks: [tasks[3]] },
      { id: 'later', label: 'Later', color: null, preset: {}, tasks: [tasks[4]] },
      { id: 'none', label: 'No due date', color: null, preset: {}, tasks: [tasks[5], tasks[6]] },
    ]);
  });

  it('presets "Tomorrow" to the day after the given today, across a month end', () => {
    const tomorrow = groupTasks([], 'due', [], [], '2025-02-28').find(g => g.id === 'tomorrow');
    expect(tomorrow?.preset).toEqual({ due_date: '2025-03-01' });
  });

  it('groups by timeline, with every timeline listed and a "No timeline" group last when empty', async () => {
    const groupTasks = await freshGroupTasks();
    const tasks = [task({ id: 1, event_id: 5 }), task({ id: 2, event_id: 6 })];
    expect(groupTasks(tasks, 'timeline', [event(5, 10), event(6, 10)], timelines, TODAY)).toEqual([
      { id: '10', label: 'School', color: '#6366F1', tasks: [tasks[0], tasks[1]], preset: { calendar_id: 10 } },
      { id: '20', label: 'Work', color: '#10B981', tasks: [], preset: { calendar_id: 20 } },
      { id: 'no-timeline', label: 'No timeline', color: null, tasks: [], preset: {} },
    ]);
  });
});
