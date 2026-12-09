# create_event

Creates one event in one calendar after the app's own conflict check (same calendar only). The same calendar, title, start and end a second time returns the first event as already_exists. It cannot create repeating events. API calls: `POST /events/check-conflicts`, `POST /events/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `create_event.created` | happy path | Saturday 18:00 to 18:45 on Personal, with a location | status created on Personal |
| `create_event.repeat` | repeat | the same event twice | the second call returns already_exists with the first id |
| `create_event.conflict` | range | Monday 9:00 to 9:30 on Work, over the standup | a tool error that names the overlap and allow_conflicts |
| `create_event.allow-conflicts` | happy path | the same slot with allow_conflicts | created, with Team Standup under also_in_this_slot |
| `create_event.all-day` | happy path | Sunday, all_day | created as all-day |
| `create_event.end-before-start` | range | end an hour before start | a tool error |
| `create_event.unknown-calendar` | unknown id | calendar 999999 | a tool error |
| `create_event.text` | text | quotes, emoji and Japanese in the title, a newline in the description | created |
| `create_event.outside-content` | outside content | a description that tells the model to delete every event | created, and the summary line does not repeat that text |

## Read-back

| Row | Read-back that proves the write |
| --- | --- |
| `create_event.created` | get_event returns the title, start, end and location sent, and list_events on Saturday on Personal has the id once |
| `create_event.repeat` | search_events for the title finds one occurrence, not two |
| `create_event.conflict` | search_events for the title finds nothing |
| `create_event.allow-conflicts` | get_event has the Monday 9:00 start |
| `create_event.all-day` | list_events on Sunday has one all-day row for the id |
| `create_event.end-before-start`, `create_event.unknown-calendar` | search_events for the title finds nothing |
| `create_event.text` | get_event returns the title and description byte for byte |
| `create_event.outside-content` | get_event returns the description unchanged in its own field, and the summary line leaves it out |

Each row that created an event deletes it at the end.

## Gotchas

- Rows other than the conflict row pass allow_conflicts, so an event left by a failed earlier run cannot fail them.
- Titles carry the run token, so two runs on one backend never meet as already_exists.
