import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { AssignmentsTab } from '../AssignmentsTab';
import { daysFromToday, makeAssignment, makeCourse } from './fixtures';
import { renderCoursesPage } from './renderCoursesPage';
import type { Assignment } from '../../../types';

vi.mock('../../../api', () => ({
  listCourses: vi.fn(),
  listAssignments: vi.fn(),
  listCalendars: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  getCourseGrade: vi.fn(async () => ({ grade: null, breakdown: {} })),
  createCourse: vi.fn(), updateCourse: vi.fn(), deleteCourse: vi.fn(),
  createAssignment: vi.fn(), updateAssignment: vi.fn(), deleteAssignment: vi.fn(),
}));
import { listAssignments, listCourses } from '../../../api';

function renderTab(assignments: Assignment[]) {
  return render(
    <AssignmentsTab
      course={makeCourse()}
      assignments={assignments}
      loading={false}
      error={null}
      onReload={() => {}}
      onCreate={async () => {}}
      onUpdate={async () => {}}
      onDelete={async () => {}}
      onScanSyllabus={() => {}}
    />,
  );
}

describe('assignment status', () => {
  it('marks unscored past work "Past due" with its date, not a growing day count', () => {
    renderTab([makeAssignment({ due_date: daysFromToday(-30), score: null })]);
    expect(screen.getByText(/^Past due · /)).toBeInTheDocument();
    expect(screen.queryByText(/overdue/i)).toBeNull();
  });

  it('marks scored work "Graded"', () => {
    renderTab([makeAssignment({ due_date: daysFromToday(-30), score: 18, max_score: 20 })]);
    expect(screen.getByText('Graded')).toBeInTheDocument();
    expect(screen.queryByText(/^Past due/)).toBeNull();
  });

  it('counts not-graded work in the toolbar instead of calling it open', () => {
    renderTab([
      makeAssignment({ id: 1, score: null }),
      makeAssignment({ id: 2, score: 10, max_score: 10 }),
    ]);
    expect(screen.getByText('2 assignments · 1 not graded')).toBeInTheDocument();
  });
});

describe('course list counts', () => {
  beforeEach(() => {
    vi.mocked(listCourses).mockResolvedValue([makeCourse()]);
  });

  it('shows "N past due" for unscored work past its date', async () => {
    vi.mocked(listAssignments).mockResolvedValue([makeAssignment({ due_date: daysFromToday(-2) })]);
    renderCoursesPage();
    const row = await screen.findByRole('button', { name: /Distributed Systems/ });
    expect(await within(row).findByText('1 past due')).toBeInTheDocument();
  });

  it('shows "N not graded" when nothing is past due', async () => {
    vi.mocked(listAssignments).mockResolvedValue([makeAssignment({ due_date: daysFromToday(5) })]);
    renderCoursesPage();
    const row = await screen.findByRole('button', { name: /Distributed Systems/ });
    expect(await within(row).findByText('1 not graded')).toBeInTheDocument();
  });
});
