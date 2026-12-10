# Home

The landing page at /home: greeting, header actions (New event, Capture), stat tiles, up next, the activity heatmap, the energy map, grades and the weekly review card.

## Sub-features

- Last week names the last full Monday to Sunday (`HO1`).
- The activity heatmap counts every occurrence of a recurring event (`HO2`).
- While data loads, Activity and Energy map show visible skeletons (`HO3`).
- The tasks due count stays neutral. Only the overdue badge is red (`HO4`).
- The New event label meets contrast (`HO5`). Stat tile labels are sentence case (`HO6`).
- Up next rows cut no day, time or badge, and the Grades card cuts no ring figure, course line or percentage. Event titles and course names may end in an ellipsis (`X9`).

## How to get to it (user POV)

- Sidebar Home, or /home. The app opens here after onboarding.

## Driving it with verify-loomassist

- case `home` (layout sizes) for the labels, counts, contrast and header actions.
- case `home-loading` holds `/events/` and the energy map for 8 seconds and reads the skeletons with no retry.

## Gotchas

- The weekly review card asks `/reviews/weekly?week_start=` and gets 404 when no review is cached. The plans allowlist that 404. The punch-list item HO9 (answer 200 with null) is a deferred P2 with no check.
- HO2 needs the seeded Tuesday to be in the past. On a Monday seed day the check passes without looking.
- Up next rows are buttons named "Title, Day Time. Open event". Grades rows are the list items that hold a `ringText` figure.
- The page formats dates in the browser locale. Pages run in en-US, so the expressions build en-US strings.
