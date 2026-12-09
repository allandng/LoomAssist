import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SyllabusTab } from '../SyllabusTab';
import { daysFromToday, makeCourse } from './fixtures';
import type { Event } from '../../../types';

const timeline = { id: 4, name: 'CS 244', description: '', color: '#22C55E' };
const PATH = 'C:\\Users\\sam\\Documents\\Fall\\cs244-syllabus.pdf';

function renderTab(course = makeCourse(), events: Event[] = []) {
  return render(
    <MemoryRouter>
      <SyllabusTab course={course} timelines={[timeline]} events={events} eventsError={null} onReloadEvents={() => {}} onScan={() => {}} onEdit={() => {}} />
    </MemoryRouter>,
  );
}

function makeEvent(i: number): Event {
  const day = daysFromToday(i + 1);
  return {
    id: i + 1, title: `Lecture ${i + 1}`, start_time: `${day}T10:00:00`, end_time: `${day}T11:00:00`,
    calendar_id: 4, is_recurring: false,
  } as Event;
}

describe('Syllabus file row', () => {
  it('names the scanned file and keeps the full path in a tooltip', () => {
    renderTab(makeCourse({ syllabus_path: PATH }));
    expect(screen.getByText('Scanned syllabus')).toBeInTheDocument();
    expect(screen.getByText('cs244-syllabus.pdf')).toHaveAttribute('title', PATH);
    expect(screen.queryByText(PATH)).toBeNull();
  });
});

describe('Linked events cap', () => {
  it('says how many of the events it shows', () => {
    renderTab(makeCourse({ timeline_id: 4 }), Array.from({ length: 30 }, (_, i) => makeEvent(i)));
    expect(screen.getAllByRole('listitem')).toHaveLength(25);
    expect(screen.getByText('Showing 25 of 30 events')).toBeInTheDocument();
  });

  it('says nothing when every event fits', () => {
    renderTab(makeCourse({ timeline_id: 4 }), Array.from({ length: 3 }, (_, i) => makeEvent(i)));
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });
});
