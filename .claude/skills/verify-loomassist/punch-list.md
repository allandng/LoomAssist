# v3 redesign punch list

This is the audit the verification plans cite. A check's `ids` field in `plans/*.json` names items in this list, and `features/*.md` shows the ids each screen's checks prove. It records what was found before the fixes; the plans say what is checked now.

Goal: finish the v3 redesign so `feat/ui-ux-redesign-v3` is ready to merge.

Source: five read-only audits against `frontend-ui/DESIGN.md` at commit 7d5458a. 125 screen items plus the token drift scan. The per-item detail reports (file and line for each item) were working files of that audit and are not in the repo. Evidence labels there are observed (screenshot), measured (script or run), read (code) and inferred.

Counts: 19 P0, 51 P1, 55 P2.

- P0 means wrong data, a destructive action with no confirm, or a layout that breaks at 1280 or at the 960 minimum window.
- P1 means a DESIGN.md rule broken on a main path, a missing state, or a contrast failure.
- P2 means polish.

Sizes: S under 30 lines, M under 150.

Item ids: SH shell, SE settings, SR sync review, ON onboarding, SI sign-in, CA calendar, MO sheets and modals, HO home, TA tasks, FO focus, CO courses, JO journal, IN inbox, X cross-cutting. The number is the rank inside the detail report.

## What blocks the merge

These eight root causes account for most of the P0 list. Fix them first.

| # | Root cause | Evidence | Where the fix lives |
|---|---|---|---|
| X1 | Only the event editor sends naive local timestamps. Drag, resize, quick create, snooze, inbox scheduling and templates send UTC `Z` strings. The calendar's "find free time" returns 500 today. One dragged event then makes find-free return 500 for every caller. | Measured on the scratch database: find-free with the UI's `Z` window gives 500. A PUT with `Z` strings is stored as sent. Find-free with a naive window then gives 500. After a revert it gives 200. | `api.ts` converts on send. Backend find-free and autopilot read times through `parse_local`. |
| X2 | `listEvents()` sends no limit and the backend default is 100. Event 101 and later never appear. | Read: `api.ts:39`, `routers/events.py:113`. 14 callers. | `api.ts` pages until done. |
| X3 | Adding a task with no event returns the first such task instead of creating one. Every standalone "add task" after the first is dropped. | Measured: two POSTs with different notes both returned task id 2. `routers/tasks.py:45`. | `routers/tasks.py` dedupes only for a real event id. |
| X4 | Button labels on the accent fill measure 1.82:1 in high contrast and 3.41:1 in dark. `--text-dim` content measures 2.99:1 in light. Tokens built from `var()` on `:root` keep their dark value in light and high contrast (`--focus-ring`, shadow edge rings, soft tints). | Measured by `contrast.py`. Observed in `hc-home.png`. | `styles/tokens.css`. |
| X5 | Recurring events are handled as one master row. One drag rewrites the whole series. Counts, dots, filters and the heatmap skip every occurrence after the first. | Read: CalendarPage.tsx:735, :808, :1168. Observed: "This week 0" beside five standups. | Calendar lane (CA1, CA2, CA4, CA5) and `components/shared/DensityHeatmap.tsx`. |
| X6 | The top bar has no layout below 1600. The date title collapses to a chevron at 1280. The view switcher is hidden at 960. | Observed: `calendar-default.png`, `min-calendar-week.png`. | Shell lane (SH1). |
| X7 | `ModalFooter` sits inside the scrolling body of all 12 modals. Save and Delete fall below the fold at 1280. | Read: ModalShell.tsx:163. Observed: `sheet-event-editor-existing.png`. | Sheets lane (MO1). |
| X8 | Four destructive actions have no confirm. | Read. | SR1, MO3, SE2, CA5. |

## Shared work that lanes depend on

One shared lane lands these before the screen lanes start.

| # | Change | Unblocks |
|---|---|---|
| S1 | `api.ts`: page `listEvents`; convert event and schedule times to naive local on send; keep the backend error code on thrown errors; add `transcribeJournal` and `updateJournalEntry` | X1, X2, JO1, JO9, IN1 |
| S2 | `styles/tokens.css`: on-accent label at 4.5:1 or better in all three themes; `--text-dim` at AA; re-declare derived tokens per theme | X4, SH2, SH7, CA8, HO5, JO3 |
| S3 | `components/ui`: EmptyState action variant; StatTile label in sentence case; `.ring > svg`; hide key hints from Segmented names; the 23 drift findings in Controls, Field and Button | HO6, HO7, TA5, JO2, SH1 |
| S4 | `components/shared/DensityHeatmap`: count expanded occurrences; cap the cell size | HO2, HO8 |
| S5 | `contexts`: `openEventEditor` takes an `onSaved` callback; SyncContext exposes `loaded` and `error` | IN3, SE3 |
| S6 | `lib`: one theme applier (the CommandPalette copy clears high contrast); `lib/platform` and `lib/time` become the only copies; "Go to Focus" | SE6, SH5 |
| S7 | Backend: `routers/tasks.py` dedupe (X3); find-free and autopilot tolerate offset-aware times (X1); `seed_demo.py` anchors on today | X1, X3, verification |
| S8 | Backend, optional: inbox propose returns `source: ai or fallback` | IN1 |

## Shell (lane A1)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| SH1 | P0 | M | Date title gone at 1280, view switcher hidden at 960 | Title gets a floor. Search and AI collapse to icons. The switcher becomes a "Week" menu when narrow. |
| SH2 | P0 | S | Primary button labels unreadable in high contrast | S2 |
| SH3 | P0 | S | "Synced just now" in local mode with no connections | Trust the label only when a connection exists |
| SH4 | P1 | M | Tab walks out of the shortcut sheet, jump-to-date and the disconnect dialog | One lane-local focus trap hook |
| SH5 | P1 | S | Windows shortcut sheet shows Mac glyphs | Build labels with `modParts` |
| SH6 | P1 | S | Sidebar shortcut keys read as counts beside Inbox "7" | Show the key on hover and in the tooltip |
| SH7 | P1 | S | Uppercase group labels fail AA | S2 |
| SH8 | P1 | S | "Ask AI" looks like a text field but starts the microphone | Render it as a mic button, or accept typed text |

P2: SH9 local-mode avatar and status dot. SH10 page title shown twice. SH11 search loading state (M, deferred). SH12 document title "react-src".

## Settings (lane A1)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| SE1 | P0 | S | A deep link to `/settings#data` scrolls the whole window and hides the top bar | Scroll the page's own container |
| SE2 | P0 | S | "Reset to defaults" wipes custom shortcuts in one click | `confirm()` first |
| SE3 | P1 | M | "No connections yet" while loading or when the backend is down | Skeleton rows and an error row with Retry (needs S5) |
| SE4 | P1 | M | Two full nav columns at 960 leave a 460px page | Settings rail starts as icons below 1200 |
| SE5 | P1 | S | Several filled primary buttons in one scroll | Download and Sync now become secondary |

P2: SE6 helper copies (M). SE7 nav highlight follows scroll (M, deferred). SE8 one ProviderGlyph set. SE9 wrong icon on "Sign in".

## Sync review (lane A1)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| SR1 | P0 | S | "Replace local" and "Reject & remember" act on one click or one key | `confirm()` on the button and the key path |
| SR2 | P1 | S | A load error and "Nothing to review" show together | Gate the empty state on the error |

P2: SR3 listbox semantics and a visible focus ring. SR4 key hint line in body copy. SR5 layout at 960.

## Onboarding and sign-in (lane A1)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| SI1 | P0 | S | At 960x640 the card is taller than the window and the page cannot scroll, so "Continue without an account" is unreachable (inferred from a 757px card) | The shell scrolls. Same in onboarding. |
| ON1 | P1 | S | A key hint in welcome body copy | Cut the clause |

P2: ON2 one brand mark. ON3 uppercase labels. ON4 silent poll failure. SI2 in-app form errors (M, deferred). SI3 "Continue" becomes "Open LoomAssist".

## Calendar (lane A2)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| CA1 | P0 | M | Dragging, resizing or snoozing one occurrence rewrites the whole series | Apply the time-of-day delta to the series. On a day change ask "This event or all events". "This event" skips the date and creates a one-off copy. |
| CA2 | P0 | M | The peek and the editor show the series start date on a December occurrence. Edit drops the occurrence. | Carry the occurrence through the peek into the editor (editor half is MO21) |
| CA3 | P0 | S | Events past 100 vanish | S1 |
| CA4 | P0 | M | "This week 0", no mini-calendar or year dots, "save week" skips recurring classes | Feed the expanded occurrences to every count, dot and filter |
| CA5 | P1 | S | One click selects all 120 occurrences. The delete confirm hides the scope. | Key selection by occurrence. Name the scope in the confirm. |
| CA6 | P1 | S | At 960 the grid gets 460px | Panel starts collapsed below 1200 |
| CA7 | P1 | S | Weekday labels and the urgent chip fail contrast | `--text-muted`. Chip text on `--bg-main`. |
| CA8 | P1 | S | Today disc unreadable in high contrast | S2 |
| CA9 | P1 | S | Agenda headers stack "MON" over a lone "7" | One left-aligned "Mon, Dec 7" row |
| CA10 | P1 | M | "No timelines yet" while loading. A blank grid when the backend is down. | Loading and error states with Retry |
| CA11 | P1 | S | Countdown chips on every event, meetings included | Deadline-like events only. Neutral until under 24 hours. |
| CA12 | P1 | S | "Save week as template" floats over the grid | Move it into the panel's Templates menu |
| CA13 | P1 | S | Key hint in empty-state copy | Remove it |
| CA14 | P1 | S | With no timelines, a click on the grid does nothing | Offer "Create a timeline first" |
| CA20 | P1 | S | Panel pill says "Synced" in local mode (twin of SH3, CalendarPage.tsx:219) | Same rule as SH3 |

P2: CA15 warnings dock cap and local date. CA16 panel footer actions. CA17 one time format. CA18 year view labels. CA19 quick create keeps typed text.

## Sheets and modals (lane A3)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| MO1 | P0 | S | Save and Delete below the fold. Footer floats mid-panel in short sheets. | Footer leaves the scrolling body |
| MO2 | P0 | S | Time inputs clip AM/PM | Widen the input |
| MO3 | P0 | S | Sync merge "Replace local" has no confirm | `confirm()` |
| MO21 | P0 | S | Editor subtitle and date show the series start (editor half of CA2) | Show the occurrence date and "Repeats weekly, editing all events" |
| MO22 | P0 | S | Typing a date into the editor's Date field empties End time, and Create event fails with "Save failed". Found after the audit, by two of three simulated users. | Write the year with four digits. Store a start and end only as `YYYY-MM-DD` or `YYYY-MM-DDTHH:mm` |
| MO4 | P1 | M | No way to see or edit per-day times. Edits skip override days with no hint. | "Same time every day" toggle with a row per day |
| MO5 | P1 | S | Delete, Mark as missed, Skip and Add to task board fail with no message | Error toasts |
| MO6 | P1 | M | Undo reports success but changes nothing for study blocks. Redo does nothing after a create. | Real undo and redo, or no entry |
| MO7 | P1 | M | Event templates cannot be renamed or edited | Rename and Edit in the template manager |
| MO8 | P1 | M | Availability says the link stays open, but closing the modal stops polling. End before start is accepted. | Honest hint. Invalid state. |
| MO9 | P1 | S | Timeline editor and sync merge lose edits on Esc | `confirmOnClose` when dirty |
| MO10 | P1 | S | A failed slot lookup reads "No free slot" | Separate error from none. Fix the copy. |
| MO11 | P1 | S | Empty states without an action | Add the action |
| MO12 | P1 | S | Autopilot blocks all land on the first timeline. A partial failure gets no undo. | Timeline select. Undo in `finally`. |

P2: MO13 time-block modal title and validation. MO14 round new events to 15 minutes. MO15 remove the duplicate "Skip this date". MO16 editor column alignment. MO17 hour select in study blocks. MO18 raw error text in sync merge. MO19 syllabus Back keeps results. MO20 ICS import with no timelines.

## Home (lane A4)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| HO1 | P0 | S | "Last week" shows the current week on every day but Monday, so the review is never found | Key on the last full week |
| HO2 | P0 | M | Activity heatmap is empty despite a daily standup | S4 |
| HO3 | P1 | S | Activity and Energy cards are blank boxes while loading | Skeleton needs a width |
| HO4 | P1 | S | A red 0 over grey "6 overdue" | Neutral count. Overdue gets the red badge. |
| HO5 | P1 | S | "New event" label unreadable in high contrast | S2 |
| HO6 | P1 | S | Uppercase stat tile labels | S3 |

P2: HO7 one primary per surface. HO8 heatmap cell size (S4). HO9 a 404 in the console on every load (backend, deferred). HO10 stat line states a fact.

## Tasks (lane A4)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| TA0 | P0 | S | Adding a second task with no timeline does nothing | S7 (X3) |
| TA1 | P1 | S | Using a template silently adds a 30-minute calendar event | Create a plain task (needs S7) |
| TA2 | P1 | S | Columns clip at 1280. "No timeline" sits off-screen. | Columns share the width. "No timeline" comes first when it has tasks. |
| TA3 | P1 | S | Hints and counts in `--text-dim` fail AA | `--text-muted` |

P2: TA4 template hint promises recurrence. TA5 two primaries. TA6 empty column teaches. TA7 date picker for due dates (M, deferred). TA8 remove the event heatmap from the panel. TA9 overdue is red everywhere.

## Focus (lane A4)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| FO1 | P0 | M | At 1280 each column is 135px and titles wrap one letter per line | Column floor, list fallback when narrow, narrower timer below 1440 |
| FO2 | P0 | M | The timer resets when you leave Focus. The session is lost and the tray still says running. | Timer state moves to the focus store with an end timestamp |
| FO3 | P1 | M | Cards are buttons that contain buttons | The title becomes the button |
| FO4 | P1 | S | List titles cut to "Com…" while badges keep full width | Metadata wraps under the title |
| FO5 | P1 | S | "Nothing left today" while loading | Skeleton rows |
| FO6 | P1 | S | "No tasks yet" when a filter hides finished tasks | Filtered-empty state |

P2: FO7 Escape leaves full screen. FO8 search on the board.

## Courses (lane A5)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| CO1 | P0 | M | At 960 the assignments table clips Score and the edit and delete buttons (inferred from the grid arithmetic) | Container query. Title wins space. |
| CO2 | P1 | M | "Done" means "graded". Handed-in work shows "225 days overdue" forever. | Badges "Graded" and "Past due". The real done flag is deferred. |
| CO3 | P1 | S | Three empty states have no action | Add the action |

P2: CO4 collapsed rail states. CO5 full local path shown. CO6 "Showing 25 of N". CO7 discard confirm on dirty forms.

## Journal (lane A5)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| JO1 | P1 | M | Stop saves at once. A failed transcription throws the recording away. | Record, preview in the text box, then save. Keep the take on failure. (needs S1) |
| JO2 | P1 | S | Mic icon sits in the corner of the record button | S3 |
| JO3 | P1 | S | Record, Save and Capture labels unreadable in high contrast. Stop glyph fails. | S2. Stop uses a soft error fill. |
| JO4 | P1 | S | Scores, times and counters in `--text-dim` | `--text-muted` |
| JO5 | P1 | S | Uppercase labels over content | Sentence case |

P2: JO6 one hue per mood. JO7 key hint on Save. JO8 draft survives navigation. JO9 edit saved entries (M, deferred). JO10 errors stop saying "backend".

## Inbox (lane A5)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| IN1 | P1 | M | With local AI off, "Propose time" shows a sparkles "Proposed" badge on a plain first-free slot | Neutral "First free slot" badge and a line that says AI is off (needs S8) |
| IN2 | P1 | M | "Schedule" writes to the first timeline and never says which | Show the target timeline as a menu |
| IN3 | P1 | M | "Adjust" then "Schedule" creates two events | Archive the item when the editor saves (needs S5) |
| IN4 | P1 | S | A filled primary on every row | Secondary |

P2: IN5 archive toast with Undo. IN6 Tabs with counts. IN7 key hint on the button. IN8 page and panel drift. IN9 edit captured text (M, deferred).

## Found after the audit (cross-cutting)

| Id | Sev | Size | What the user sees | Fix |
|---|---|---|---|---|
| X9 | P0 | S | Text cut by its own box. One-hour week pills lost their time row, and two time fields cut AM. The skill passed 25 of 25 cases with both. | The skill's `notClipped` check on week and day pills, month cells, the event sheet's date and time fields, Home Up next and Grades, and task cards |

## Token drift baseline

The token drift scan (a working script, not in the repo) at 7d5458a: 43 findings in 17 of 245 files.

| Measure | Count |
|---|---|
| literal colors | 2 |
| radius | 5 |
| duration | 8 |
| easing | 3 |
| shadow | 2 |
| spacing | 14 |
| theme branching in code | 8 |
| emoji | 1 |
| font, z-index, fallbacks, window dialogs, unlabeled icon buttons, undefined tokens | 0 |

By owner: shared 27 (23 in `components/ui`), A1 14, A2 2, the rest 0. The same script reruns after the build.

## Proposed cut for tonight

In: all 19 P0, all 51 P1, and each small P2 that sits in a file the lane already has open.

Deferred, with the reason:

- CO2 real "done" flag on assignments. It needs a model field.
- HO9 console 404. It needs a backend response change and nothing is wrong on screen.
- Backend conflict checks and find-free ignore recurring occurrences. The migration plan moves both client-side (plan finding 7).
- P2 items of size M: SH11, SE7, SI2, TA7, JO9, IN9.
- Stored `Z` timestamps already in a database stay as they are. Readers will tolerate them. No data migration tonight.

## Not reviewed

No screenshot exists for these, so their findings come from code only: most modals other than the event and timeline editors, onboarding steps 2 to 4, sync review with items, connection detail, the recorder while recording, the inbox capture panel, hover and drag states, and high contrast on Tasks, Focus, Courses, Journal, Inbox and Settings. Lane C's verification run in Phase 3 covers them.
