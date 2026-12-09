# delete_event

Deletes one event for good and returns it, so it can be created again. A repeating event is deleted only with entire_series=true. Deleting an event that is gone is an error. API call: `DELETE /events/{id}`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `delete_event.deleted` | happy path | an event this row made | status deleted, the deleted event in the result, "cannot be undone" |
| `delete_event.twice` | order | the same id a second time | a tool error, "Event N was deleted by an earlier call" |
| `delete_event.repeating-refused` | range | the Team Standup id without entire_series | a tool error that points to cancel_occurrence |
| `delete_event.unknown` | unknown id | event 999999 | a tool error |

## Read-back

| Row | Read-back that proves the write |
| --- | --- |
| `delete_event.deleted` | get_event on the id is a "No event with id" error |
| `delete_event.twice` | search_events for the title finds nothing |
| `delete_event.repeating-refused` | get_event still returns Team Standup |
| `delete_event.unknown` | list_calendars still has four calendars |

## Gotchas

- A second delete of the same id names the earlier delete instead of saying the id is unknown. LoomAssist can give a deleted id to a new event, so the server refuses changes to that id until a read shows an event with it again.
- The matrix never sends entire_series=true. Deleting the seeded standup would break every row that counts it. Run that case by hand on an event you made, if needed.
