import type { Assignment, Course } from '../../../types';
import { todayYMD } from '../../inbox/timeFormat';

export function makeCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 1,
    name: 'Distributed Systems',
    code: 'CS 244',
    instructor: 'Dr. Rivera',
    syllabus_path: null,
    timeline_id: null,
    grade_weights: '[]',
    color: '#6366F1',
    ...overrides,
  };
}

export function makeAssignment(overrides: Partial<Assignment> = {}): Assignment {
  return {
    id: 1,
    course_id: 1,
    title: 'Problem set 1',
    due_date: daysFromToday(3),
    weight_category: null,
    score: null,
    max_score: 20,
    event_id: null,
    ...overrides,
  };
}

/** Local YYYY-MM-DD `n` days from today (negative = past). */
export function daysFromToday(n: number): string {
  const now = new Date();
  return todayYMD(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
}
