import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { makeAssignment, makeCourse } from './fixtures';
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

const OTHER = makeCourse({ id: 2, name: 'Compilers', code: 'CS 143' });

beforeEach(() => {
  localStorage.clear();
  vi.mocked(listCourses).mockResolvedValue([makeCourse(), OTHER]);
  vi.mocked(listAssignments).mockResolvedValue([makeAssignment()]);
});

async function editCourseName(value: string) {
  renderCoursesPage();
  fireEvent.click(await screen.findByRole('button', { name: /^Distributed Systems/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  const form = await screen.findByRole('region', { name: 'Edit course' });
  fireEvent.change(within(form).getByLabelText(/^Name/), { target: { value } });
  return form;
}

const discardDialog = () => screen.queryByRole('alertdialog', { name: 'Discard unsaved changes?' });

// The dialog queue is module state, so a test must answer its dialog before it ends.
async function keepEditing() {
  await act(async () => { fireEvent.click(within(discardDialog()!).getByRole('button', { name: 'Keep editing' })); });
}

describe('unsaved course edits', () => {
  it('ask before another course replaces them, and stay on Keep editing', async () => {
    await editCourseName('Distributed Systems II');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Compilers/ })); });
    const dialog = discardDialog()!;
    expect(dialog).toBeInTheDocument();
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' })); });
    expect(within(screen.getByRole('region', { name: 'Edit course' })).getByLabelText(/^Name/)).toHaveValue('Distributed Systems II');
  });

  it('switch course after Discard', async () => {
    await editCourseName('Distributed Systems II');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Compilers/ })); });
    await act(async () => { fireEvent.click(within(discardDialog()!).getByRole('button', { name: 'Discard' })); });
    expect(screen.queryByRole('region', { name: 'Edit course' })).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Compilers' })).toBeInTheDocument();
  });

  it('ask before Cancel drops them', async () => {
    const form = await editCourseName('Distributed Systems II');
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Cancel' })); });
    expect(discardDialog()).toBeInTheDocument();
    await keepEditing();
  });

  it('do not ask when nothing changed', async () => {
    const form = await editCourseName('Distributed Systems');
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Cancel' })); });
    expect(discardDialog()).toBeNull();
    expect(screen.queryByRole('region', { name: 'Edit course' })).toBeNull();
  });
});

describe('unsaved assignment edits', () => {
  it('ask before Cancel drops them', async () => {
    renderCoursesPage();
    fireEvent.click(await screen.findByRole('button', { name: /^Distributed Systems/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit assignment' }));
    const form = await screen.findByRole('region', { name: 'Edit assignment' });
    fireEvent.change(within(form).getByLabelText('Score'), { target: { value: '18' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Cancel' })); });
    expect(discardDialog()).toBeInTheDocument();
    await keepEditing();
  });

  it('ask before a tab change drops them', async () => {
    renderCoursesPage();
    fireEvent.click(await screen.findByRole('button', { name: /^Distributed Systems/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit assignment' }));
    fireEvent.change(within(await screen.findByRole('region', { name: 'Edit assignment' })).getByLabelText('Score'), { target: { value: '18' } });
    await act(async () => { fireEvent.click(screen.getByRole('tab', { name: /Grades/ })); });
    expect(discardDialog()).toBeInTheDocument();
    await keepEditing();
    expect(screen.getByRole('tab', { name: /Assignments/ })).toHaveAttribute('aria-selected', 'true');
  });
});
