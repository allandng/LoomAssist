# LoomAssist feature map

One file per screen. Each file says what the screen does, how a user reaches it, which plan cases drive it, and what trips a check. Punch-list ids appear in backticks only when a plan check carries them; `verify.mjs lint` fails when a backticked id has no check or a checked id has no file.

## Screens

- [Shell: sidebar, top bar, palette, shortcut sheet, notifications](./shell.md)
- [Calendar: month, week, day, year, agenda, quick peek, quick create](./calendar.md)
- [Sheets and modals: event editor, timeline editor, every reachable dialog](./sheets.md)
- [Home](./home.md)
- [Tasks](./tasks.md)
- [Focus](./focus.md)
- [Courses](./courses.md)
- [Journal](./journal.md)
- [Inbox](./inbox.md)
- [Settings: device, account, connections](./settings.md)
- [Sync review](./sync-review.md)
- [Onboarding](./onboarding.md)
- [Sign-in](./sign-in.md)

## How the map lines up with the plans

- `plans/screens.json` (order 1) reads only. Every screen runs in dark, light and high contrast at 1280x820. Layout-sensitive screens also run at 960x640 and 1600x900. Backend faults and cloud data are mocked with `routes`.
- `plans/flows.json` (order 2) changes data in the run's temp database, in dark at 1280x820. It runs after the screens so a screen never sees a flow's leftovers.
- A check's `ids` field names the punch-list items it proves. The list is [`../punch-list.md`](../punch-list.md). A check without ids is coverage: the screen renders, its text is readable, its controls are on screen.
- Event names come from the seeded week, never from "today". `{{MON}}` to `{{SUN}}` are the dates of the Monday-to-Sunday week that holds the seed day.

## Ids per file

| File | Ids |
| --- | --- |
| shell.md | SH1 to SH8 |
| calendar.md | CA1 to CA14, CA20, X9 |
| sheets.md | MO1 to MO12, MO21, X9 |
| home.md | HO1 to HO6, X9 |
| tasks.md | TA0 to TA3, X9 |
| focus.md | FO1 to FO6 |
| courses.md | CO1 to CO3 |
| journal.md | JO1 to JO5 |
| inbox.md | IN1 to IN4 |
| settings.md | SE1 to SE5 |
| sync-review.md | SR1, SR2 (MO3 lives in sheets.md) |
| onboarding.md | ON1, SI1 |
| sign-in.md | SI1 |
