# Courses

The courses page at /courses: a course list in the left panel and, for the selected course, assignments, grades with a projection slider, and the syllabus tab.

## Sub-features

- At 960 the assignment table keeps its Edit, Delete and Score cells on screen (`CO1`).
- No badge counts days overdue. Past-due unscored work reads Past due and its due date, like Past due · Jan 6 (with the year when it is not this year). Scored work reads Graded (`CO2`).
- The empty Grades and Syllabus states each offer an action (`CO3`).

## How to get to it (user POV)

- Sidebar Courses, or /courses. The first course is selected. Tabs switch between assignments, grades and syllabus.

## Driving it with verify-loomassist

- case `courses` (layout sizes) on the seeded courses.
- case `courses-past-due` mocks one course with a 2020 past-due assignment and a graded one.
- case `courses-empty` mocks a course with no assignments and no timeline.

## Gotchas

- `loom:courses:selected` picks the course. The mocked cases use id 9101 so they never touch a seeded course.
- The seed has no unscored past-due assignment, which is why CO2 runs on a mock.
- The top bar also has an h1 ("Courses"). The course title is `h1[class*='_detailTitle_']`.
- The third CO3 empty state ("No events on this timeline yet") needs a linked timeline with no events and has no check yet.
