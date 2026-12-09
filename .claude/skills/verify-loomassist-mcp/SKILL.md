---
name: verify-loomassist-mcp
description: Verify the LoomAssist MCP server (mcp-server/, the 12 calendar and task tools) the way a client uses it, over stdio, against a backend on a seeded temp database. Runs protocol conformance in both eras, lints the tool list, and runs a per-tool test matrix where every write is read back. Use after changing mcp-server/ or a backend route it calls, or to check the server before registering it. Never touches the real loom.sqlite3.
---

# verify-loomassist-mcp

Starts the backend on a temp database with verify-loomassist, then drives `python -m loom_mcp` over stdio with `mcp_probe.py`, a client with no SDK in between. Three layers: conformance (`check`), the tool list (`tool_lint.py`), and what each tool does (`run_matrix.py` with `matrix.json`).

Run everything from the repo root in PowerShell. The checkout needs `mcp-server/` and `uv` on PATH. On the first start uv creates `mcp-server/.venv` and installs `mcp` and `httpx`.

## Launch

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs up --backend-only
$env:LOOM_API_URL = 'http://127.0.0.1:8000'
$mcp = (Resolve-Path mcp-server).Path -replace '\\', '/'
$server = "uv run --quiet --directory '$mcp' python -m loom_mcp"
```

`up --backend-only` seeds a temp database with `seed_demo.py`, starts only the API on 127.0.0.1:8000, and ends with `UP: ready  api http://127.0.0.1:8000`. See the verify-loomassist skill for its options (`--seed-today`, `--repo`) and its doctor.

## Conformance

```powershell
python .claude/skills/verify-loomassist-mcp/scripts/mcp_probe.py --server $server discover
python .claude/skills/verify-loomassist-mcp/scripts/mcp_probe.py --server $server --era legacy discover
python .claude/skills/verify-loomassist-mcp/scripts/mcp_probe.py --server $server check --call-tools
python .claude/skills/verify-loomassist-mcp/scripts/mcp_probe.py --server $server --era legacy check --call-tools
```

- `discover` prints `era modern`, `version 2026-07-28` and `server loomassist 0.1.0`. With `--era legacy` it prints `era legacy` and `version 2025-11-25`.
- `check --call-tools` ends with `26 checks, 0 failed, 0 warning(s)` in the modern era and `20 checks, 0 failed, 1 warning(s)` in the legacy era. The legacy warning is mcp_probe noting the old handshake, which `--era legacy` forces. Exit code 0 means no check failed.
- `--call-tools` calls each tool with no arguments. Every one must refuse before it touches the API, so it is safe on the temp database. Never point it at the real app.

## Tool list

```powershell
python .claude/skills/verify-loomassist-mcp/scripts/mcp_probe.py --server $server list --out "$env:TEMP\loom-mcp-tools.json"
python .claude/skills/verify-loomassist-mcp/scripts/tool_lint.py "$env:TEMP\loom-mcp-tools.json"
```

`list` ends with `12 tool(s), modern server, protocol 2026-07-28`. `tool_lint.py` ends with `12 tool(s), 0 failure(s), 1 warning(s)`: update_event has 7 optional arguments, which is by design (each field it can change).

## Test matrix

```powershell
python .claude/skills/verify-loomassist-mcp/scripts/run_matrix.py --era modern
python .claude/skills/verify-loomassist-mcp/scripts/run_matrix.py --era legacy
python .claude/skills/verify-loomassist-mcp/scripts/run_matrix.py --era modern --only create_event
python .claude/skills/verify-loomassist-mcp/scripts/run_matrix.py --lint
```

- Runs the 63 rows of `matrix.json`, one tools/call at a time through mcp_probe's client. Each row prints PASS, FAIL or ERROR, with each failing check under it. FAIL is a server or backend problem. ERROR is a matrix problem, such as a variable that was never saved.
- Every write row reads its change back with a read tool (list_events, get_event, search_events, list_tasks), so "the call said created" is never the check. Rows delete the events they make.
- It finds the API, seed day and evidence folder from the live verify-loomassist run, and refuses to run (exit 2) when there is none or `--api` is a different address. `--test-backend` skips that check for a stand-in API.
- It starts the server itself with `LOOM_API_URL` set, from `--repo` (default: this checkout), or from `--server`.
- The last line reads `MATRIX: PASS  rows 63/63 passed (0 failed, 0 errors)  checks N/N passed  era modern`. The report JSON goes to the run's evidence folder.
- `--lint` starts nothing. It checks that every row is cited in `features/<tool>.md`, every cited row exists, and every write row has a read-back. It prints `LINT: PASS  63 rows across 12 tools, 35 write rows with a read-back`.

The feature map is `features/README.md` plus one file per tool, with each row, what it sends, what it expects and the read-back that proves each write.

## Backend down

```powershell
$env:LOOM_API_URL = 'http://127.0.0.1:9'
python .claude/skills/verify-loomassist-mcp/scripts/mcp_probe.py --server $server call list_calendars
```

Prints `isError True` and `LoomAssist is not running. Ask the user to open the app, then try again.` and exits 2 (mcp_probe's code for a tool error). The server stays up. Set `LOOM_API_URL` back before the next step.

## Cleanup

```powershell
node .claude/skills/verify-loomassist/scripts/verify.mjs down
Remove-Item Env:LOOM_API_URL
```

`down` stops only the backend `up` started and prints `real db    unchanged` and `DOWN: done`. Probe and matrix runs start and close their own server process each time.

## Helpers

- `scripts/mcp_probe.py` and `scripts/tool_lint.py`: copied unchanged from allandng/askillissue at commit a82fd19 (`plugins/ai-eng/skills/mcp-server/scripts/`). Line 2 of each names the source. Update them by copying again, not by editing here.
- `scripts/run_matrix.py`: the matrix runner. Standard library only. Checks: `isError`, `text`, `notText`, `summaryNot` (the first content line), and `path` with `equals`, `notEquals`, `count`, `min`, `max`, `matches`, `isNull`, `notNull`, optionally filtered by `where`. Paths read structuredContent, such as `event.id`, `events.0.title` or `calendars[name=Work].id`. Variables: `{{MON}}` to `{{SUN}}` and `{{TODAY}}` of the seeded week, `{{MON+7}}` to move a date by days, `{{RUN}}` (unique per run) and every value a `save` stored.
- `test/test_run_matrix.py`: proves the runner against `mcp-server/tests/stub_api.py` on a free port, in both eras, including a row that must FAIL and one that must ERROR. Run it with `$env:LOOM_MCP_DIR` set when the checkout has no `mcp-server/`.

```powershell
python .claude/skills/verify-loomassist-mcp/test/test_run_matrix.py
```

## Gotchas

- `mcp_probe.py` splits `--server` with POSIX `shlex`, which eats backslashes. Write the `--directory` path with forward slashes and in single quotes, as `$mcp` and `$server` above do.
- Windows PowerShell 5.1 strips the double quotes from an inline JSON argument, so `--args '{"event_id": "1"}'` arrives as invalid JSON. Write the arguments to a file and pass `--args "@path\to\args.json"`. `run_matrix.py` needs neither, since it sends the arguments itself.
- `LOOM_API_URL` must be loopback, or the server exits 2 at start. A trailing carriage return in it (from a value read on Windows) makes the server crash with a traceback instead.
- No MCP tool deletes a task or restores a cancelled date. Those stay in the temp database. The cancel row uses the seeded Wednesday in the modern era and Thursday in the legacy era, so one `up` takes one run of each; run `down` and `up` before a third.
- `find_free_time` and "never in the past" use the real clock, not the seed day. The free-time rows look at the week after the seeded one.
- Writes from MCP clients share a lock file in the temp folder, so two matrix runs at once wait on each other rather than interleave.
- The backend advertises itself over mDNS on the LAN while it runs.
