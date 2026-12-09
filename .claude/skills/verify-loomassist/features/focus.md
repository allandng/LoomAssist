# Focus

The focus page at /focus: a board or list of tasks to focus on, the sidebar of today's work, and the Pomodoro timer panel.

## Sub-features

- Board columns keep a 240px floor or the page falls back to the list. The timer panel narrows to 272px below 1440 (`FO1`).
- The timer keeps running when you leave Focus and come back (`FO2`).
- In both the board and the list layout, a card is not a button that holds buttons or links. The title is the button (`FO3`).
- List titles up to 30 characters are not cut (`FO4`).
- While loading, the sidebar does not say nothing is left (`FO5`).
- A filter that hides finished tasks does not say there are none (`FO6`).

## How to get to it (user POV)

- Sidebar Focus, or /focus. The Layout switch in the toolbar picks Board or List. With no saved choice, the page picks Board only when the board has room for three 240px columns, so at the usual sizes it opens on List.
- Start in the Pomodoro timer panel runs a 25 minute work round.

## Driving it with verify-loomassist

- case `focus-board` (layout sizes) checks the default layout, then switches to Board and to List and checks FO3 in each. case `focus-list`, case `focus-loading` (held `/tasks/` and `/events/`), case `focus-filtered-empty` (mocked all-done task list).
- case `flow-focus-timer` starts the timer, leaves through the sidebar for 5 seconds, comes back and reads the progress ring.

## Gotchas

- The timer's progress ring is role progressbar named "Focus: 24:51 remaining". FO2 reads it and expects at most 24:52 left of 25:00.
- The flow leaves through the sidebar, not a page load, because a reload is a different case from leaving the page.
- `loom:focus:view` set to `list` or `kanban` opens that layout. The board has `focus-col-<status>` sections and the list has `focus-list-<status>` sections.
