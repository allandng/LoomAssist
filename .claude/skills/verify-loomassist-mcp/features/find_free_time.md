# find_free_time

Finds free slots of a given length inside daily hours. Busy time is every timed event in every calendar, repeating dates, travel time and lecture prep included; all-day events do not block. Slots start on quarter hours and never in the past. Read only. API call: `GET /events/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `find_free_time.slots` | happy path | 60 minutes on the Monday after the seeded week, 9 to 18 | the first slot at 11:00 (standup 9:00 to 9:30, kickoff 10 to 11), none in the Dentist hour, which carries 20 minutes of travel |
| `find_free_time.all-day-does-not-block` | happy path | 60 minutes on the Tuesday after, which holds an all-day deadline | the first slot at 9:30, right after the standup |
| `find_free_time.too-wide` | range | a 100-day window | a tool error naming the 92-day limit |
| `find_free_time.hours-reversed` | range | day_start_hour 18, day_end_hour 9 | a tool error with an example |
| `find_free_time.duration-range` | range | `duration_minutes: 0` | a tool error naming the argument |

## Read-back

None needed. It changes nothing.

## Gotchas

- The server uses the real clock, not the seed day. The rows look at the week after the seeded one so no slot is in the past.
- A row that leaves an event behind in the next week moves these slots. Write rows clean up after themselves for that reason.
