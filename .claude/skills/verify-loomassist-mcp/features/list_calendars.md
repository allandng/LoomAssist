# list_calendars

Lists the user's calendars (the app calls them timelines) with id, name and color. Read only. API call: `GET /calendars/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `list_calendars.all` | happy path | no arguments | Work and Fitness once each, colors as #rrggbb |
| `list_calendars.extra-argument` | extra | `verbose: true` | a tool error naming the stray argument |

## Read-back

None needed. It changes nothing. Setup uses it to save the Work, Personal, School and Fitness ids for every other row.

## Gotchas

- Ids are strings in every MCP result, even though the API stores integers.
