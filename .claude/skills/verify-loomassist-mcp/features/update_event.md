# update_event

Changes the fields passed on one event and keeps the rest (checklist, reminder and so on). Moving start alone keeps the length. A move runs the same conflict check as create_event. The old values are not kept. API calls: `POST /events/check-conflicts`, `PUT /events/{id}`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `update_event.rename` | happy path | a new title on an event this row made | status updated, "Changed: title" |
| `update_event.move-keeps-length` | happy path | a new start only, on a 45-minute event | status updated |
| `update_event.clear-location` | text | `location: ""` | status updated |
| `update_event.conflict` | range | a move onto the Monday standup on Work | a tool error, "Not updated" |
| `update_event.nothing` | missing | only event_id | a tool error, "Nothing to change" |
| `update_event.unknown` | unknown id | event 999999 | a tool error |

## Read-back

| Row | Read-back that proves the write |
| --- | --- |
| `update_event.rename` | get_event has the new title, and the location and start it had before |
| `update_event.move-keeps-length` | get_event starts at 20:30 and ends at 21:15, 45 minutes later |
| `update_event.clear-location` | get_event has location null and the same title |
| `update_event.conflict` | get_event still has the Saturday start and the Personal calendar |
| `update_event.nothing` | get_event has the title it was created with |
| `update_event.unknown` | search_events for the title sent finds nothing |

Each row that created an event deletes it at the end.

## Gotchas

- On a repeating event an update changes every date and start must stay on the first date. The matrix does not update the seeded standup, so other rows can rely on it.
