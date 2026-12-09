import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { daysFromToday, makeAssignment, makeCourse } from './fixtures';
import { renderCoursesPage } from './renderCoursesPage';

vi.mock('../../../api', () => ({
  listCourses: vi.fn(),
  listAssignments: vi.fn(async () => []),
  listCalendars: vi.fn(async () => []),
  listEvents: vi.fn(async () => []),
  getCourseGrade: vi.fn(async () => ({ grade: null, breakdown: {} })),
  createCourse: vi.fn(), updateCourse: vi.fn(), deleteCourse: vi.fn(),
  createAssignment: vi.fn(), updateAssignment: vi.fn(), deleteAssignment: vi.fn(),
}));
import { listAssignments, listCourses } from '../../../api';

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('loom:panel:courses', '1');
});

describe('collapsed course rail', () => {
  it('names each course with its past-due count', async () => {
    vi.mocked(listCourses).mockResolvedValue([makeCourse()]);
    vi.mocked(listAssignments).mockResolvedValue([makeAssignment({ due_date: daysFromToday(-3) })]);
    renderCoursesPage();
    expect(await screen.findByRole('button', { name: 'Distributed Systems, 1 past due' })).toBeInTheDocument();
  });

  it('offers Retry when the list failed to load', async () => {
    vi.mocked(listCourses).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce([makeCourse()]);
    renderCoursesPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Could not load courses. Retry' }));
    expect(await screen.findByRole('button', { name: /^Distributed Systems/ })).toBeInTheDocument();
  });

  it('offers Add course in the rail when there are none', async () => {
    vi.mocked(listCourses).mockResolvedValue([]);
    renderCoursesPage();
    const rail = await screen.findByRole('complementary', { name: 'Courses' });
    fireEvent.click(await within(rail).findByRole('button', { name: 'Add course' }));
    expect(await screen.findByRole('textbox', { name: /Name/ })).toBeInTheDocument();
  });
});
