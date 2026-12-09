import { describe, it, expect } from 'vitest';
import { groupTasks, NO_TIMELINE_GROUP } from '../taskUtils';
import type { Task, Event, Calendar } from '../../../types';

const timelines: Calendar[] = [
  { id: 10, name: 'School', description: '', color: '#6366F1' },
  { id: 20, name: 'Work', description: '', color: '#10B981' },
];

function task(id: number, event_id: number): Task {
  return {
    id, event_id, is_complete: false, note: `Task ${id}`, added_at: '2026-12-01T00:00:00',
    status: 'backlog', priority: 'med', due_date: '',
  };
}

const lecture = { id: 5, title: 'Lecture', calendar_id: 10 } as Event;

describe('groupTasks by timeline', () => {
  it('puts plain tasks first, where most of them now live', () => {
    const groups = groupTasks([task(1, 0), task(2, 5)], 'timeline', [lecture], timelines, '2026-12-09');
    expect(groups.map(g => g.id)).toEqual([NO_TIMELINE_GROUP, '10', '20']);
  });

  it('keeps the empty "No timeline" column last', () => {
    const groups = groupTasks([task(2, 5)], 'timeline', [lecture], timelines, '2026-12-09');
    expect(groups.map(g => g.id)).toEqual(['10', '20', NO_TIMELINE_GROUP]);
  });
});
