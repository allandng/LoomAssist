# list_tasks

Lists tasks from the task board: open (default), done or all, with id, title, status, priority, due date and the pinned event. Read only. API call: `GET /tasks/`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `list_tasks.open` | happy path | no arguments | the seeded open task "Update API documentation for v2 endpoints", and no done task |
| `list_tasks.done` | happy path | `status: done` | the seeded done task "Set up GitHub Actions CI pipeline", and no open task |
| `list_tasks.limit` | many | `status: all, limit: 1` | one task, omitted above zero |
| `list_tasks.bad-status` | type | `status: finished` | a tool error naming status |

## Read-back

None needed. It changes nothing. It is the read-back for every task write.

## Gotchas

- Read-backs pass `limit: 500` so a task this run made is never cut off by the default limit of 100.
- A task's title is the API's `note` field.
