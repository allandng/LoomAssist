# Focus

The focus page at /focus: a board or list of tasks to focus on, the sidebar of today's work, and the Pomodoro timer panel.

## Sub-features

- Board columns keep a 240px floor or the page falls back to the list. The timer panel narrows to 272px below 1440 (`FO1`).
- The timer keeps running when you leave Focus and come back (`FO2`).
- Cards are not buttons that hold buttons (`FO3`).
- List titles up to 30 characters are not cut (`FO4`).
- While loading, the sidebar does not say nothing is left (`FO5`).
- A filter that hides finished tasks does not say there are none (`FO6`).

## How to get to it (user POV)

- Sidebar Focus, or /focus. Start in the Pomodoro timer panel runs a 25 minute work round.

## Driving it with verify-loomassist

- case `focus-board` (layout sizes), case `focus-list`, case `focus-loading` (held `/tasks/` and `/events/`), case `focus-filtered-empty` (mocked all-done task list).
- case `flow-focus-timer` starts the timer, leaves through the sidebar for 5 seconds, comes back and reads the progress ring.

## Gotchas

- The timer's progress ring is role progressbar named "Focus: 24:51 remaining". FO2 reads it and expects at most 24:52 left of 25:00.
- The flow leaves through the sidebar, not a page load, because a reload is a different case from leaving the page.
- `loom:focus:view` set to `list` opens the list layout.
