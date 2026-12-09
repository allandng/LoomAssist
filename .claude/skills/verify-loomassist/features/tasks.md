# Tasks

The task board at /tasks: board and list layouts grouped by timeline, due date, priority or status, a quick add, search, the task templates panel, habits and Plan week.

## Sub-features

- Each quick add creates its own task (`TA0`).
- A task template creates a plain task and no calendar event (`TA1`).
- Board columns keep a 240px floor and fit, and No timeline comes first when it has tasks (`TA2`).
- Toolbar and panel counts use the muted text color (`TA3`).

## How to get to it (user POV)

- Sidebar Tasks, or /tasks. The Layout switch picks Board or List.
- In List, type in "Add a task and press Enter".
- Task templates live in the left panel. New template opens a small form.

## Driving it with verify-loomassist

- case `tasks` (layout sizes) for column fit, ordering and count colors.
- case `flow-tasks` adds two tasks, reloads, completes one, then makes and uses a template and deletes it.
- Plan week is driven from case `modal-draft-week` in sheets.md.

## Gotchas

- `loom:tasks:view` set to `list` opens the list layout.
- A task checkbox is named `Mark "Title" done`, and `Mark "Title" not done` once complete.
- A template button's name is its name plus its priority badge, so match it with a regex.
- The flow leaves its tasks in the temp database. It deletes its template.
