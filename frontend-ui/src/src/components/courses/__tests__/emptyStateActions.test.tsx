import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { GradesTab } from '../GradesTab';
import { SyllabusTab } from '../SyllabusTab';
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

const timeline = { id: 4, name: 'CS 244', description: '', color: '#22C55E' };

describe('Grades empty state', () => {
  it('offers "Add assignment"', () => {
    const onAdd = vi.fn();
    render(
      <GradesTab
        course={makeCourse()} assignments={[]} grade={null} loading={false} error={null}
        onReload={() => {}} assumedPct={80} onAssumedPct={() => {}} onEditWeights={() => {}}
        onAddAssignment={onAdd}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Add assignment' }));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it('opens the new-assignment form on the Assignments tab', async () => {
    vi.mocked(listCourses).mockResolvedValue([makeCourse()]);
    renderCoursesPage();
    fireEvent.click(await screen.findByRole('tab', { name: /Grades/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add assignment' }));
    expect(screen.getByRole('tab', { name: /Assignments/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('region', { name: 'New assignment' })).toBeInTheDocument();
  });
});

describe('Courses load errors', () => {
  it('say the local service did not respond, not "backend"', async () => {
    vi.mocked(listCourses).mockRejectedValue(new TypeError('Failed to fetch'));
    renderCoursesPage();
    expect(await screen.findByText("Could not load courses. LoomAssist's local service did not respond. Retry, or restart the app.")).toBeInTheDocument();
  });

  it('show the error and Retry in the main pane, never "No courses yet"', async () => {
    vi.mocked(listCourses).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce([makeCourse()]);
    renderCoursesPage();
    const main = await screen.findByRole('main');
    expect(await within(main).findByText(/^Could not load courses\./)).toBeInTheDocument();
    expect(screen.queryByText('No courses yet')).toBeNull();

    fireEvent.click(within(main).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Distributed Systems' })).toBeInTheDocument();
  });
});

describe('Syllabus empty states', () => {
  beforeEach(() => { vi.mocked(listCourses).mockReset(); });

  it('offers one "Link timeline" action when no timeline is linked', () => {
    const onEdit = vi.fn();
    render(
      <MemoryRouter>
        <SyllabusTab course={makeCourse()} timelines={[]} events={[]} eventsError={null} onReloadEvents={() => {}} onScan={() => {}} onEdit={onEdit} />
      </MemoryRouter>,
    );
    const buttons = screen.getAllByRole('button', { name: 'Link timeline' });
    expect(buttons).toHaveLength(1);
    expect(within(screen.getByRole('status')).getByRole('button', { name: 'Link timeline' })).toBe(buttons[0]);
    fireEvent.click(buttons[0]);
    expect(onEdit).toHaveBeenCalledOnce();
  });

  it('offers "Open calendar" when the linked timeline has no events', () => {
    render(
      <MemoryRouter initialEntries={['/courses']}>
        <Routes>
          <Route path="/courses" element={
            <SyllabusTab course={makeCourse({ timeline_id: 4 })} timelines={[timeline]} events={[]} eventsError={null} onReloadEvents={() => {}} onScan={() => {}} onEdit={() => {}} />
          } />
          <Route path="/calendar" element={<p>Calendar route</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open calendar' }));
    expect(screen.getByText('Calendar route')).toBeInTheDocument();
  });
});
