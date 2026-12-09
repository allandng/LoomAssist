# create_task

Adds a task to the task board, optionally pinned to an event. The app keeps one task per event. The same title and event while that task is open returns the first task as already_exists. API call: `POST /tasks/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `create_task.created` | happy path | a title, priority med, a due date and 30 minutes | status created, priority med |
| `create_task.repeat` | repeat | the same title twice | the second call returns already_exists with the first id |
| `create_task.pinned-taken` | order | pinned to Sprint 9 Kickoff, which already has a task | a tool error, "already has task" |
| `create_task.unknown-event` | unknown id | pinned to event 999999 | a tool error |
| `create_task.bad-priority` | type | `priority: urgent` | a tool error naming priority |
| `create_task.bad-due-date` | type | `due_date: soon` | a tool error naming due_date |

## Read-back

| Row | Read-back that proves the write |
| --- | --- |
| `create_task.created` | list_tasks open has the id once, with the title, due date and estimate sent |
| `create_task.repeat` | list_tasks all has the title once |
| `create_task.pinned-taken`, `create_task.unknown-event`, `create_task.bad-priority`, `create_task.bad-due-date` | list_tasks all has no task with the title sent |

## Gotchas

- No MCP tool deletes a task, so tasks this run made stay in the temp database. Their titles carry the run token.
