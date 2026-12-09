# get_event

Returns one event by id with its full description, location and repeat rule. For a repeating event, start and end are its first occurrence. Read only. API call: `GET /events/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `get_event.repeating` | happy path | the Team Standup id | repeats on Monday to Friday, the seeded description, start on the seeded Monday at 9:00 |
| `get_event.unknown` | unknown id | 999999 | a tool error that says the event may have been deleted |
| `get_event.extra-argument` | extra | `id` next to `event_id` | a tool error naming the stray argument |

## Read-back

None needed. It changes nothing. It is the read-back for most event writes.

## Gotchas

- An event that was deleted and one that never existed get the same error, so a read-back after delete_event expects that error.
