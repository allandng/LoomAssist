# list_events

Lists what is on the calendar between start and end, with each repeating event expanded into one row per date, plus now and the time zone. Read only. API call: `GET /events/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `list_events.week` | happy path | the seeded Monday to Sunday | Sprint Planning on Monday, Deep Work Block at its seeded times, now as local time with no offset |
| `list_events.repeating-expanded` | happy path | the week after | Team Standup five times, the Friday one at 9:00 |
| `list_events.calendar-filter` | happy path | the seeded week on Fitness | at least two rows, all on Fitness |
| `list_events.limit` | many | `limit: 1` | one row, omitted above zero, the summary says more were left out |
| `list_events.end-before-start` | range | Friday to Monday | a tool error |
| `list_events.missing` | missing | no arguments | a tool error naming start |
| `list_events.wrong-type` | type | `limit: "5"` | a tool error (arguments are strict, no coercion) |
| `list_events.unknown-calendar` | unknown id | calendar 999999 | a tool error that points to list_calendars |

## Read-back

None needed. It changes nothing. Write rows use it to read their own changes back.

## Gotchas

- A date alone means midnight for start and the end of that day for end.
- The repeat count reads the week after the seeded one, because cancel_occurrence rows cancel one standup in the seeded week.
