# complete_task

Marks a task done, or open again with completed=false. Setting the value a task already has changes nothing. API call: `PUT /tasks/{id}`.

## Rows

| Row | Dimension | Sends | Expects |
| --- | --- | --- | --- |
| `complete_task.done` | happy path | a task this row made | completed true |
| `complete_task.again` | repeat | the same task twice | no error, still completed |
| `complete_task.reopen` | happy path | done, then `completed: false` | completed false |
| `complete_task.unknown` | unknown id | task 999999 | a tool error that points to list_tasks |
| `complete_task.wrong-type` | type | `task_id: 7` as a number | a tool error naming task_id |

## Read-back

| Row | Read-back that proves the write |
| --- | --- |
| `complete_task.done` | list_tasks done has the id, and list_tasks open does not |
| `complete_task.again` | list_tasks all has the title once, completed |
| `complete_task.reopen` | list_tasks open has the id |
| `complete_task.unknown` | list_tasks all has no task 999999 |
| `complete_task.wrong-type` | seeded task 7, which is in progress, is not among the done tasks |

## Gotchas

- `complete_task.wrong-type` assumes seed_demo.py's autoincrement ids on a fresh database, where task 7 is "Refactor calendar event expansion logic".
