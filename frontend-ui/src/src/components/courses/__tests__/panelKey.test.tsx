// The shell's B toggles the open page's panel through `loom-panel-toggle`.
// Courses answers it the way Tasks and Focus do: one press collapses the
// course list, the next expands it, and the choice is kept.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useMemo } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useShortcuts } from '../../../hooks/useShortcuts';
import { makeCourse } from './fixtures';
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
import { listCourses } from '../../../api';

/** The shell's B binding (App.tsx): it tells the open page to toggle its panel. */
function ShellPanelKey() {
  useShortcuts(useMemo(() => [{
    key: 'b',
    handler: () => window.dispatchEvent(new CustomEvent('loom-panel-toggle', { detail: { dest: 'courses' } })),
  }], []));
  return null;
}

beforeEach(() => { localStorage.clear(); });

describe('Courses panel key', () => {
  it('collapses the course list on one press of B and expands it on the next', async () => {
    vi.mocked(listCourses).mockResolvedValue([makeCourse()]);
    render(<ShellPanelKey />);
    renderCoursesPage();
    expect(await screen.findByRole('button', { name: 'Collapse course list' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('button', { name: 'Expand course list' })).toBeInTheDocument();
    expect(localStorage.getItem('loom:panel:courses')).toBe('1');

    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.getByRole('button', { name: 'Collapse course list' })).toBeInTheDocument();
    expect(localStorage.getItem('loom:panel:courses')).toBe('0');
  });
});
