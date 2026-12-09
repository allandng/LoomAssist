# LoomAssist MCP server

Lets Claude read and edit your LoomAssist calendar and task board. Claude can list
what is on a day, find an event by name, look for free time, add, move or delete
events, cancel one date of a repeating event, and add or finish tasks.

The server is a thin adapter over the LoomAssist app's own HTTP API on
`127.0.0.1:8000`. It never opens the SQLite file. Writes go through the same routes
and checks as the app's event editor, including its conflict check. It speaks MCP
over stdio, so it runs only as a child process of a client that has registered it.

LoomAssist must be running for the tools to work. If it is not, every tool answers
"LoomAssist is not running. Ask the user to open the app, then try again." If another
program answers on that port instead, every tool says the program there is not LoomAssist.
The server itself stays up.

## Connect it

You need [uv](https://docs.astral.sh/uv/). On first start, uv creates `mcp-server/.venv`
and installs the two dependencies, `mcp` and `httpx`.

### Claude Code

`.mcp.json` at the repo root registers the server as `loomassist`. Open Claude Code in
the repo and approve the server when it asks. Claude Code starts it on demand:

```
uv run --quiet --directory ${CLAUDE_PROJECT_DIR:-.}/mcp-server python -m loom_mcp
```

### Claude Desktop

Claude Desktop reads `%APPDATA%\Claude\claude_desktop_config.json` on Windows and
`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS. Add this
entry under `mcpServers`, changing the two paths to where uv and this folder are on
your machine, then restart Claude Desktop:

```json
{
  "mcpServers": {
    "loomassist": {
      "command": "C:\\Users\\you\\.local\\bin\\uv.exe",
      "args": ["run", "--quiet", "--directory", "C:\\path\\to\\LoomAssist\\mcp-server", "python", "-m", "loom_mcp"],
      "env": { "LOOM_API_URL": "http://127.0.0.1:8000" }
    }
  }
}
```

### Settings

| Variable | Default | Meaning |
|---|---|---|
| `LOOM_API_URL` | `http://127.0.0.1:8000` | The LoomAssist API. Only loopback addresses are accepted (`127.0.0.0/8`, `::1`, `localhost`). Anything else stops the server at start with exit code 2. |
| `LOOM_MCP_TIMEOUT` | `10` | Above 0, at most 3600. Seconds to wait for each read, and for each change before the tool answers that the change may still be applied. A change still running then keeps going for up to 120 seconds, and the next change waits for it. |
| `LOOM_MCP_LOG` | `WARNING` | Log level: `DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL`. Logs go to stderr, never stdout. |

A value the server cannot use stops it at start with exit code 2 and one line on stderr
that names the setting.

Times are the computer's local time, as in LoomAssist. On Windows the server ignores a
`TZ` variable, which Windows would read in place of the computer's zone.

The HTTP client ignores proxy settings from the environment and does not follow
redirects, so calendar data cannot be routed off the machine.

## Tools and what each one changes

LoomAssist calls calendars "timelines". All times are local wall-clock time on this
computer, `YYYY-MM-DDTHH:MM:SS`, with no offset. A time sent with an offset or `Z` is
converted to local time before it is stored. An argument that names a day (a due date,
the date to cancel) keeps the date as written, and any time after it is ignored. An
all-day event's days also keep the date as written, but a time of day other than
midnight is refused, since the event has none. A time the computer's clock skips when it springs forward (02:30 on
a US spring-forward night) is refused, and `find_free_time` never offers a slot that
starts, ends or runs across a change of the clocks. Each slot `find_free_time` offers is the
earliest start in a free gap, and its `free_from` and `free_until` give the whole gap within
the daily hours. Dates from 1970-01-02 to 2999-12-31 are
accepted; the app itself stores events only from 1970 to 2100.

| Tool | Changes | API call |
|---|---|---|
| `list_calendars` | Nothing | `GET /calendars/` |
| `list_events` | Nothing. Repeating events are expanded into one row per date | `GET /events/` |
| `search_events` | Nothing. Matches title, description or location | `GET /events/` |
| `get_event` | Nothing | `GET /events/` |
| `find_free_time` | Nothing | `GET /events/` |
| `list_tasks` | Nothing | `GET /tasks/` |
| `create_event` | Adds one event. If the calendar already shows an event with the same calendar, title, start and end (a repeated call, or one date of a repeating event), nothing is added and that event is returned. Refused if the slot overlaps an event in the same calendar, unless `allow_conflicts` is true | `POST /events/check-conflicts`, `POST /events/` |
| `update_event` | Rewrites only the fields you pass on one event; its other fields, such as its checklist and reminder, are kept. On a repeating event the change applies to every date; start must stay on the series' stored start date and each occurrence must stay under 24 hours. A series whose weekdays have their own times takes no new start or end. An all-day event takes dates, not times. A move runs the same conflict check, and does not move events set to follow it: `dependents_not_moved` names them. If every value already matches, nothing is written and the status is `unchanged`. The old values are not kept | `POST /events/check-conflicts`, `PUT /events/{id}` |
| `delete_event` | Deletes one event for good. A repeating event is deleted only with `entire_series=true`. The deleted event is returned, so it can be created again, with any tasks still pinned to it. The app can give the deleted id to a new event, so the server refuses changes to that id until a tool result shows an event with that id again, such as a read or a `create_event` that returns that id | `GET /tasks/`, `DELETE /events/{id}` |
| `cancel_occurrence` | Adds one date to a repeating event's skipped dates. The rest of the series stays | `POST /events/{id}/skip-date` |
| `create_task` | Adds one task, optionally pinned to an event. LoomAssist keeps one task per event. A repeat while the task is open adds nothing | `POST /tasks/` |
| `complete_task` | Marks one task done, or open again. A task that already has that value, such as an open task in progress, is left as it is | `GET /tasks/`, `PUT /tasks/{id}` |

Bad arguments are refused before anything is sent to the app. The error names the
argument and gives an example. An argument the tool does not have is refused too.

An error result means nothing changed, except an error that says the change may still be
applied (the app did not answer in time or failed mid-change). A change the app made
whose answer could not be read back is not an error: the result says it was made, and
its `event` or `task` is null.

A request the protocol layer cannot read, such as text holding half of a character (a
lone UTF-16 surrogate), is answered with a JSON-RPC error that says why. Nothing is run.

## What reaches Claude

Everything a tool returns is sent to Claude, the model behind the client, as part of the
conversation: event titles, times, descriptions, locations, calendar names and task
text. With Claude Desktop or Claude Code that conversation goes to Anthropic. Do not
connect the server if your calendar holds anything you would not paste into a chat.

The server does nothing on its own. It runs only while a client that you registered it
with has it open, it answers only that client's calls, and it keeps no data between
calls. Calendar text is returned in its own fields and never in the summary line, and
the server tells the model to treat that text as data, not instructions.

## Limits

- Repeating events cannot be created here, only edited, cancelled for one date, or
  deleted. Moving a repeating event must keep its stored start date; changing the
  weekdays is not offered. A series whose weekdays have their own times (set in the
  app's editor) cannot be given a new time here, because those times would not move.
  For a repeating event `get_event` returns `first_occurrence`, the first date the
  calendar shows, next to the stored start and end.
- The conflict check is the app's own. It compares each event's stored first span, so a
  later date of a repeating event does not block a new event. It also counts all-day
  events, and a series' stored first date even when the calendar does not show that
  date. `find_free_time` counts neither as busy, so when one of them is the blocker the
  refusal names it and offers `allow_conflicts=true` rather than another search. `create_event` and
  `update_event` list everything else in that slot, repeating dates included, under
  `also_in_this_slot`: at most 20 rows, with `also_in_this_slot_omitted` counting the
  rest.
- Writes from MCP clients run one at a time, across every server process on this
  machine, through a lock file in the temp folder. A change made in the app's own
  window at the same moment is not covered by that lock.
- A change the app is slow to finish is never cancelled, because the app finishes it
  anyway. The tool answers that it may still be applied, keeps the write lock until it
  ends, and the next change waits for it.
- A stored event whose start or end cannot be read (for example an imported time before
  1970 with an offset, which Windows cannot convert), or whose times the calendar math
  cannot use (a series that starts in year 9999 or runs for thousands of years, or a
  travel time that reaches past year 1), is left out of every list. Each
  result names such events under `unreadable_event_ids`, `get_event` says why, and
  `delete_event` can still remove them.
- `update_event` clears an event's missed mark, as a save in the app's editor does.
- An event with no reminder keeps none when `update_event` changes it. The app then
  records that empty reminder as set by the user, as its own editor does on save.
- A deleted event is gone. The API has no undo. Its id can come back on a new event, and
  tasks pinned to it stay pinned to that id. Each server process remembers the ids it
  deleted; another process, or the app's window, does not know about them.

## Development

```
cd mcp-server
uv run pytest
```

| File | Tests |
|---|---|
| `tests/test_timeutil.py`, `test_recurrence.py`, `test_calendar_ops.py` | Time parsing, repeat expansion and free-time math, as pure functions |
| `tests/test_backend_http.py` | `HttpBackend` against a mock transport: paths, request bodies, paging, error messages |
| `tests/test_tools.py` | Every tool through the SDK's in-process client, against an in-memory backend, in both protocol eras |
| `tests/test_stdio.py` | The real server process over stdio, against `tests/stub_api.py`, a loopback stand-in for the LoomAssist API. Every write is read back from the stub's store |
| `tests/test_locking.py` | The write lock |

`loom_mcp/backend.py` is the only module that talks to the API. Moving the calendar to
another store means writing one new class with the same methods as `HttpBackend`.

## Versions

Checked 2026-12-09.

- MCP Python SDK `mcp` 2.3.0, with `mcp-types` 2.3.0. That was the newest release that day.
- Protocol revision 2026-07-28. The server also serves clients that open with the older
  `initialize` handshake, at revision 2025-11-25.
- Python 3.11 or newer. Tested on 3.13.
