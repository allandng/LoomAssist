# Tasks

The task board at /tasks: board and list layouts grouped by timeline, due date, priority or status, a quick add, search, the task templates panel, habits and Plan week.

## Sub-features

- Each quick add creates its own task (`TA0`).
- A task template creates a plain task and no calendar event (`TA1`).
- Board columns share the width down to a 240px floor. When they overflow, the board scrolls sideways with a visible scrollbar or a fade, never clipped. No timeline comes first when it has tasks (`TA2`).
- Toolbar and panel counts meet 4.5:1 in every theme (`TA3`).
- Task cards cut no priority, due date, timeline or estimate. Titles and event names may end in an ellipsis (`X9`).

## How to get to it (user POV)

- Sidebar Tasks, or /tasks. The Layout switch picks Board or List.
- In List, type in "Add a task and press Enter".
- Task templates live in the left panel. New template opens a small form.

## Driving it with verify-loomassist

- case `tasks` (layout sizes) for the column floor, ordering, sideways scrolling and count contrast.
- case `flow-tasks` adds two tasks, reloads, completes one, then makes and uses a template and deletes it.
- Plan week is driven from case `modal-draft-week` in sheets.md.

## Gotchas

- `loom:tasks:view` set to `list` opens the list layout.
- A task checkbox is named `Mark "Title" done`, and `Mark "Title" not done` once complete.
- A template button's name is its name plus its priority badge, so match it with a regex.
- The board scroller is the nearest ancestor of the columns whose overflow-x is not visible. The verify Chrome runs with `--hide-scrollbars`, so checks read the scrollbar style (`scrollbar-width`, `::-webkit-scrollbar` rules), not its painted height.
- The flow leaves its tasks in the temp database. It deletes its template.
