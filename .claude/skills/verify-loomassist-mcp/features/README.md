# LoomAssist MCP tool map

One file per tool of the LoomAssist MCP server (`mcp-server/loom_mcp/server.py`). Each file says what the tool does, which `matrix.json` rows test it, and how each write is read back. `run_matrix.py --lint` fails when a row is not cited here, a cited row does not exist, or a write row has no read-back call.

## Reads

- [list_calendars](./list_calendars.md)
- [list_events](./list_events.md)
- [search_events](./search_events.md)
- [get_event](./get_event.md)
- [find_free_time](./find_free_time.md)
- [list_tasks](./list_tasks.md)

## Writes

- [create_event](./create_event.md)
- [update_event](./update_event.md)
- [delete_event](./delete_event.md)
- [cancel_occurrence](./cancel_occurrence.md)
- [create_task](./create_task.md)
- [complete_task](./complete_task.md)

## Matrix dimensions

The rows follow the per-tool test matrix in the askillissue mcp-server skill (`references/test-matrix.md` at a82fd19). Each row names its dimension: happy path, missing, type, extra, range, text, injection, unknown id, not found, many, repeat, order or outside content.

Not covered by rows, and where they are covered instead:

| Dimension | Where |
| --- | --- |
| Concurrent writes from two processes | `mcp-server/tests/test_locking.py` (the write lock file) |
| Store fails (backend down) | The offline command in SKILL.md: every tool answers that LoomAssist is not running and the server stays up |
| Model picks the right tool | Not covered. A golden tool-selection eval is the next layer |

## Seed facts the rows rely on

seed_demo.py on a fresh temp database gives calendars Work, Personal, School and Fitness; Team Standup repeating Monday to Friday at 9:00 on Work; Sprint Planning on the seeded Monday; Deep Work Block on Saturday 14:00 to 17:00; Sprint 9 Kickoff and Dentist Appointment on the next Monday, the kickoff with a task pinned to it; and 13 tasks, four of them done. Setup saves the ids, so rows never hard-code them.
