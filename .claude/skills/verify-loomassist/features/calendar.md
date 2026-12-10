# Calendar

The FullCalendar surface at /calendar with month, week, day, a custom year view and agenda, plus the left panel (timelines, This week, templates, import, availability), the quick peek and the quick create popover.

## Sub-features

- Dragging one date of a repeating event asks which dates to move. Cancel changes nothing. All events moves every date by the same time and keeps the series' first date. This event skips that date in the series and adds a one-off copy at the new time. A drag to another day asks too (`CA1`).
- The peek and the editor it opens know the clicked occurrence, not the series start (`CA2`).
- The event list asks past the backend's 100-row default (`CA3`).
- This week and the year view count each occurrence of a recurring event (`CA4`).
- One click selects one occurrence. Delete names the clicked date and offers This event and All events (`CA5`).
- At 960 the panel starts collapsed behind Show panel (`CA6`).
- Weekday labels and the today disc meet contrast (`CA7`, `CA8`).
- Agenda day headers read as one row like Mon, Dec 7, with a Today badge on today's row (`CA9`).
- Loading never claims there are no timelines. With the backend down the page offers Retry (`CA10`).
- Meetings carry no Due soon chip (`CA11`). Save week as template no longer floats over the grid (`CA12`).
- The empty day carries no key hint (`CA13`). With no timelines a slot click says to create one (`CA14`).
- The panel pill never says Synced in local mode (`CA20`).
- Week and day pills keep their title and time row inside the pill. Month cells cut no day number, pill or more link (`X9`).

## How to get to it (user POV)

- Sidebar Calendar, or /calendar. It opens on month view on the week that holds today.
- Keys 1 to 5 switch month, week, day, year and agenda. g jumps to a date. n opens a new event.
- A click on a free slot opens quick create. A click on an event pins the peek. A double click opens the editor.

## Driving it with verify-loomassist

- Screens: case `calendar-month`, case `calendar-week`, case `calendar-day`, case `calendar-year`, case `calendar-agenda`, case `calendar-select`, case `calendar-peek`, case `calendar-quick-create`.
- Faults: case `calendar-no-timelines` (empty `/calendars/`), case `calendar-loading` (held `/calendars/`), case `calendar-offline` (every API call fails).
- Flows: case `flow-create-edit-delete-event`, case `flow-drag-event`, case `flow-undo-redo`, case `flow-recurring-drag` (last, because it moves the seeded standup) answers the question three ways on Wednesday's standup (Cancel, All events, This event) and reads the API and the grid after each.

## Gotchas

- The seed lays out Monday to Sunday of the week that holds the seed day. FullCalendar weeks run Sunday to Saturday. On a Sunday `up` seeds Saturday instead, so the calendar still opens on the seeded Monday.
- Event chips are role button, named "Title, 9:00 AM to 9:30 AM, Timeline, recurring". Chrome puts a narrow no-break space before AM and PM, so match times with `\W?` as in `/^Team Standup, 10:\d\d\W?AM/`.
- A slot lane sits under the day columns. Click it with `"through": true` and the column underneath takes the click. A lane's center is the middle column, which is Wednesday in a Sunday-first week.
- Event pills are `draggable="true"` for the task board. A pointer drag may start a native HTML drag instead of FullCalendar's drag. The driver finishes such a drag with drag events, as Chrome would for a user.
- Year view day cells are buttons named like "Tuesday, December 8, 2026, 3 events" (`aria-label` and `title`). Month headers are buttons whose text CSS upper-cases, and Chrome names them by the shown text (JANUARY), so match month names with `/^january$/i`.
- The agenda header on today's row reads "Wed, Dec 9Today" as text, because the Today badge sits inside it.
- A change to one date of a repeating event (delete, drag, resize) asks in an alertdialog with Cancel, All events and This event. Its body names the date as "Wed, Dec 9".
- The dock at the bottom centre stacks the study-time (procrastination), exam-cluster, wellness and takeaway warnings, and they sit over the middle of the grid until closed. Every case that clicks or drags on the grid first closes them with their own buttons (a `click` with `all: true`, which is fine when there are none). Closing them is stored in localStorage, so a reload inside a flow keeps them closed. case `calendar-quick-create` first records, as a check that never fails, whether they cover the grid centre on first load. The study-time warnings follow the backend's real date, not the seed day.
- Drags snap to 15 minutes, so a dropped time is checked by its hour.
- The `notClipped` checks on pills stop at `.fc-timegrid-event` (month cells at `.fc-daygrid-day`), so they judge the event's own frame and never the time grid's scroller. case `calendar-day` jumps to Wednesday for its pill check, because the seed day can be a Saturday, and then to the empty Sunday.
- The page clock is moved to the seed day. The backend clock is not, so backend checks that use "now" (missed events, procrastination radar) follow the real date.
- A seed_demo.py older than 40900b9 ignores LOOM_SEED_TODAY. `doctor` reports it as "seed laid out on the seeded week".
