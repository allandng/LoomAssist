import { describe, it, expect, vi } from 'vitest';
import type { Assignment } from '../../../types';
import { TIMELINE_PALETTE } from '../../../lib/colors';
import {
  assignmentStatus, notGradedCount, parseWeights, pastDueCount, scoreLabel,
  scorePercent, serializeWeights, sortByDue, trimNumber, weightsTotal,
} from '../courseUtils';

/** Wednesday 9 December 2026, mid-afternoon: "today" for every status case. */
const NOW = new Date(2026, 11, 9, 15, 30);

function assignment(overrides: Partial<Assignment> = {}): Assignment {
  return {
    id: 1, course_id: 1, title: 'Problem set', due_date: '2026-12-20',
    weight_category: null, score: null, max_score: 20, event_id: null, ...overrides,
  };
}

/** The date as the user's locale writes it, the way the status labels show it. */
function shortDate(y: number, m: number, d: number, withYear = false): string {
  return new Date(y, m - 1, d).toLocaleDateString([], withYear
    ? { month: 'short', day: 'numeric', year: 'numeric' }
    : { month: 'short', day: 'numeric' });
}

describe('parseWeights', () => {
  it('reads every well-formed weight row', () => {
    expect(parseWeights('[{"name":"Midterm","weight":30},{"name":"Final","weight":45.5}]')).toEqual([
      { name: 'Midterm', weight: 30 },
      { name: 'Final', weight: 45.5 },
    ]);
  });

  it('drops malformed rows and keeps only the name and weight of the rest', () => {
    const json = '[null, {"name":"Midterm","weight":30}, {"name":5,"weight":10}, {"name":"Final","weight":"40"},'
      + ' {"name":"Quiz","weight":null}, {"name":"Huge","weight":1e999}, {"weight":10},'
      + ' {"name":"Labs","weight":20,"note":"drop lowest"}]';
    expect(parseWeights(json)).toEqual([
      { name: 'Midterm', weight: 30 },
      { name: 'Labs', weight: 20 },
    ]);
  });

  it.each<[string, string | null | undefined]>([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
    ['text that is not JSON', '{oops'],
    ['a JSON object', '{"name":"Midterm","weight":30}'],
    ['a JSON string', '"Midterm"'],
  ])('returns no weights for %s', (_label, json) => {
    expect(parseWeights(json)).toEqual([]);
  });
});

describe('serializeWeights', () => {
  it('writes name and weight pairs with trimmed names', () => {
    expect(serializeWeights([{ name: '  Midterm ', weight: 30 }, { name: 'Final', weight: 40.5 }]))
      .toBe('[{"name":"Midterm","weight":30},{"name":"Final","weight":40.5}]');
  });

  it('writes an empty list as []', () => {
    expect(serializeWeights([])).toBe('[]');
  });
});

describe('weightsTotal', () => {
  it('adds the weights', () => {
    expect(weightsTotal([{ name: 'A', weight: 50 }, { name: 'B', weight: 25.5 }])).toBe(75.5);
  });

  it('rounds the sum to two decimals', () => {
    expect(weightsTotal([{ name: 'A', weight: 0.1 }, { name: 'B', weight: 0.2 }])).toBe(0.3);
  });

  it('skips weights that are not finite numbers', () => {
    expect(weightsTotal([{ name: 'A', weight: 50 }, { name: 'B', weight: Number.NaN }, { name: 'C', weight: 25 }]))
      .toBe(75);
  });

  it('is 0 for no weights', () => {
    expect(weightsTotal([])).toBe(0);
  });
});

describe('assignmentStatus', () => {
  it('reads "Past due" with the date for unscored work due yesterday', () => {
    expect(assignmentStatus(assignment({ due_date: '2026-12-08' }), NOW)).toEqual({
      label: `Past due · ${shortDate(2026, 12, 8)}`, tone: 'warning', outline: false, pastDue: true,
      dueLabel: `Due ${shortDate(2026, 12, 8)}`,
    });
  });

  it('reads "Due today" for unscored work due today, later than now', () => {
    expect(assignmentStatus(assignment({ due_date: '2026-12-09' }), NOW)).toEqual({
      label: 'Due today', tone: 'warning', outline: false, pastDue: false, dueLabel: `Due ${shortDate(2026, 12, 9)}`,
    });
  });

  it('reads "Due tomorrow" for work due the next day', () => {
    expect(assignmentStatus(assignment({ due_date: '2026-12-10' }), NOW)).toEqual({
      label: 'Due tomorrow', tone: 'warning', outline: false, pastDue: false, dueLabel: `Due ${shortDate(2026, 12, 10)}`,
    });
  });

  it.each<[string, number]>([
    ['2026-12-11', 2],
    ['2026-12-16', 7],
  ])('counts the days left for work due %s', (due, days) => {
    const [y, m, d] = due.split('-').map(Number);
    expect(assignmentStatus(assignment({ due_date: due }), NOW)).toEqual({
      label: `Due in ${days} days`, tone: 'neutral', outline: true, pastDue: false, dueLabel: `Due ${shortDate(y, m, d)}`,
    });
  });

  it('shows the due date once the due day is more than a week away', () => {
    const dueLabel = `Due ${shortDate(2026, 12, 17)}`;
    expect(assignmentStatus(assignment({ due_date: '2026-12-17' }), NOW)).toEqual({
      label: dueLabel, tone: 'neutral', outline: true, pastDue: false, dueLabel,
    });
  });

  it('adds the year to a due date in another year', () => {
    const dueLabel = `Due ${shortDate(2027, 1, 5, true)}`;
    expect(dueLabel).toMatch(/2027/);
    expect(assignmentStatus(assignment({ due_date: '2027-01-05' }), NOW)).toEqual({
      label: dueLabel, tone: 'neutral', outline: true, pastDue: false, dueLabel,
    });
  });

  it('leaves the year off a due date in the current year', () => {
    expect(assignmentStatus(assignment({ due_date: '2026-12-17' }), NOW).dueLabel).not.toMatch(/2026/);
  });

  it('reads "Graded" for scored work, even past its due date', () => {
    expect(assignmentStatus(assignment({ due_date: '2026-12-01', score: 0 }), NOW)).toEqual({
      label: 'Graded', tone: 'success', outline: true, pastDue: false, dueLabel: `Due ${shortDate(2026, 12, 1)}`,
    });
  });

  it('reads "No due date" for unscored work without a date', () => {
    expect(assignmentStatus(assignment({ due_date: '' }), NOW)).toEqual({
      label: 'No due date', tone: 'neutral', outline: true, pastDue: false, dueLabel: 'No due date',
    });
  });

  it('shows an unparseable due date as written', () => {
    expect(assignmentStatus(assignment({ due_date: 'end of term' }), NOW)).toEqual({
      label: 'end of term', tone: 'neutral', outline: true, pastDue: false, dueLabel: 'end of term',
    });
  });

  it('reads "Graded" for scored work without a date', () => {
    expect(assignmentStatus(assignment({ due_date: '', score: 18 }), NOW)).toEqual({
      label: 'Graded', tone: 'success', outline: true, pastDue: false, dueLabel: 'No due date',
    });
  });
});

describe('course counts', () => {
  const list = [
    assignment({ id: 1, course_id: 1, due_date: '2026-12-01' }),
    assignment({ id: 2, course_id: 1, due_date: '2026-12-02', score: 15 }),
    assignment({ id: 3, course_id: 1, due_date: '2026-12-20' }),
    assignment({ id: 4, course_id: 2, due_date: '2026-12-01' }),
  ];

  it('counts the unscored assignments of one course', () => {
    expect(notGradedCount(list, 1)).toBe(2);
    expect(notGradedCount(list, 2)).toBe(1);
    expect(notGradedCount(list, 3)).toBe(0);
  });

  it('counts the unscored past-due assignments of one course', () => {
    expect(pastDueCount(list, 1, NOW)).toBe(1);
    expect(pastDueCount(list, 2, NOW)).toBe(1);
    expect(pastDueCount(list, 3, NOW)).toBe(0);
  });
});

describe('scoreLabel', () => {
  it.each<[string, Partial<Assignment>, string]>([
    ['score out of the maximum', { score: 18, max_score: 20 }, '18 / 20'],
    ['a fractional score', { score: 17.5, max_score: 20 }, '17.5 / 20'],
    ['a zero score', { score: 0, max_score: 20 }, '0 / 20'],
    ['a dash for a missing score', { score: null, max_score: 20 }, '— / 20'],
    ['the score alone without a maximum', { score: 18.456, max_score: null }, '18.46'],
    ['a dash with neither', { score: null, max_score: null }, '—'],
  ])('shows %s', (_label, scores, expected) => {
    expect(scoreLabel(assignment(scores))).toBe(expected);
  });
});

describe('scorePercent', () => {
  it.each<[string, Partial<Assignment>, number | null]>([
    ['the percentage of the maximum', { score: 18, max_score: 20 }, 90],
    ['one decimal place', { score: 2, max_score: 3 }, 66.7],
    ['0 for a zero score', { score: 0, max_score: 20 }, 0],
    ['nothing without a score', { score: null, max_score: 20 }, null],
    ['nothing without a maximum', { score: 5, max_score: null }, null],
    ['nothing for a zero maximum', { score: 5, max_score: 0 }, null],
    ['nothing for a negative maximum', { score: 5, max_score: -10 }, null],
  ])('gives %s', (_label, scores, expected) => {
    expect(scorePercent(assignment(scores))).toBe(expected);
  });
});

describe('trimNumber', () => {
  it.each<[number, string]>([
    [18, '18'],
    [17.5, '17.5'],
    [66.666, '66.67'],
    [0, '0'],
  ])('writes %s as %s', (n, expected) => {
    expect(trimNumber(n)).toBe(expected);
  });
});

describe('sortByDue', () => {
  it('orders by due date, then by title, without changing the input', () => {
    const input = [
      assignment({ id: 1, title: 'Lab B', due_date: '2026-12-10' }),
      assignment({ id: 2, title: 'Zeta essay', due_date: '2026-12-08' }),
      assignment({ id: 3, title: 'Lab A', due_date: '2026-12-10' }),
    ];
    expect(sortByDue(input).map(a => a.id)).toEqual([2, 3, 1]);
    expect(input.map(a => a.id)).toEqual([1, 2, 3]);
  });
});

describe('PALETTE_NAMES', () => {
  it('names every timeline palette colour, in palette order', async () => {
    // A fresh load, so the list is built in this test rather than once per file.
    vi.resetModules();
    const { PALETTE_NAMES } = await import('../courseUtils');
    expect(PALETTE_NAMES).toEqual(['Indigo', 'Green', 'Amber', 'Pink', 'Cyan', 'Violet', 'Red']);
    expect(PALETTE_NAMES).toHaveLength(TIMELINE_PALETTE.length);
  });
});
