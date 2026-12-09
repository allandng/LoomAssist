# cancel_occurrence

Cancels one date of a repeating event and keeps the rest of the series. The same date again changes nothing and returns already_cancelled. API call: `POST /events/{id}/skip-date`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `cancel_occurrence.cancelled` | happy path | Team Standup on `{{CANCEL}}` | status cancelled |
| `cancel_occurrence.repeat` | repeat | the same date twice | the second call returns already_cancelled, "Nothing changed" |
| `cancel_occurrence.no-occurrence` | range | Team Standup on the seeded Saturday | a tool error that lists the days it repeats on |
| `cancel_occurrence.not-repeating` | order | Sprint Planning, which does not repeat | a tool error that points to delete_event |
| `cancel_occurrence.bad-date` | type | `date: "next tuesday"` | a tool error naming date |

## Read-back

| Row | Read-back that proves the write |
| --- | --- |
| `cancel_occurrence.cancelled` | list_events on that date has no Team Standup, and the next day still has one |
| `cancel_occurrence.repeat` | get_event lists at least one skipped date and keeps the series start on the seeded Monday |
| `cancel_occurrence.no-occurrence` | list_events on the Friday after still has the standup |
| `cancel_occurrence.not-repeating` | get_event still returns Sprint Planning |
| `cancel_occurrence.bad-date` | list_events on the Tuesday after still has the standup |

## Gotchas

- No MCP tool restores a cancelled date, so the cancel stays in the temp database. `{{CANCEL}}` is the seeded Wednesday for the modern era and Thursday for the legacy era, so one `up` takes one run of each. A third run fails `cancel_occurrence.cancelled` with already_cancelled: run `down` and `up` first.
