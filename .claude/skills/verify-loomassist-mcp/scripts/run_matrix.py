#!/usr/bin/env python3
"""Run the per-tool test matrix against the LoomAssist MCP server over stdio, with a read-back for every write.

    python run_matrix.py                       # the default matrix, against the running verify-loomassist backend
    python run_matrix.py --era legacy          # the same rows over the initialize handshake
    python run_matrix.py --only create_event   # rows whose id contains the text
    python run_matrix.py --lint                # check the matrix and the feature map, start nothing

Each row is one or more tools/call requests sent through mcp_probe.py's client, each with checks on what came
back. Calls marked "readback" read the state a write changed, so a write passes only when the change is really
there. Variables: {{MON}} to {{SUN}} and {{TODAY}} are the seeded week, {{MON+7}} moves a date by days,
{{RUN}} is a token unique to this run, and "save" stores a value from a result for later calls.

The matrix creates, edits and deletes records. It refuses to run unless the API is the backend a live
verify-loomassist run started on its temp database, or --test-backend says the API is a stand-in.

Standard library only. Python 3.11+.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import shlex
import sys
import tempfile
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
SKILL = HERE.parent
sys.path.insert(0, str(HERE))
from mcp_probe import NoAnswer, ProtocolError, Server, Session, content_text  # noqa: E402

TOOLS = ("list_calendars", "list_events", "search_events", "get_event", "create_event", "update_event",
         "delete_event", "cancel_occurrence", "find_free_time", "list_tasks", "create_task", "complete_task")
WRITES = {"create_event", "update_event", "delete_event", "cancel_occurrence", "create_task", "complete_task"}
POINTER = Path(tempfile.gettempdir()) / "loom-verify" / "current.json"
MISSING = object()
VAR = re.compile(r"\{\{([A-Z_]+)([+-]\d+)?\}\}")
CHECK_KEYS = {"isError", "text", "notText", "summaryNot", "path", "where", "equals", "notEquals", "count", "min", "max",
              "matches", "isNull", "notNull"}


class PlanError(Exception):
    """The matrix itself is wrong: an unknown variable, a bad path, a check with no condition."""


# ---------------------------------------------------------------- variables and paths

def week_vars(seed_today: str) -> dict[str, str]:
    day = date.fromisoformat(seed_today)
    monday = day - timedelta(days=day.weekday())
    names = ("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN")
    return {"TODAY": seed_today, **{name: (monday + timedelta(days=i)).isoformat() for i, name in enumerate(names)}}


def fill(value, variables: dict[str, str]):
    if isinstance(value, dict):
        return {key: fill(item, variables) for key, item in value.items()}
    if isinstance(value, list):
        return [fill(item, variables) for item in value]
    if not isinstance(value, str):
        return value

    def one(match: re.Match) -> str:
        name, shift = match.group(1), match.group(2)
        if name not in variables:
            raise PlanError(f"unknown variable {{{{{name}}}}}. A saved value exists only after the call that saves it")
        if not shift:
            return variables[name]
        try:
            return (date.fromisoformat(variables[name]) + timedelta(days=int(shift))).isoformat()
        except ValueError:
            raise PlanError(f"{{{{{name}{shift}}}}}: only date variables can be moved by days") from None

    return VAR.sub(one, value)


def get_path(data, path: str):
    current = data
    for part in re.findall(r"\[[^\]]*\]|[^.\[\]]+", path):
        if part.startswith("["):
            key, _, wanted = part[1:-1].partition("=")
            if not isinstance(current, list):
                return MISSING
            current = next((item for item in current if isinstance(item, dict) and str(item.get(key)) == wanted), MISSING)
        elif isinstance(current, list):
            current = current[int(part)] if part.isdigit() and int(part) < len(current) else MISSING
        elif isinstance(current, dict):
            current = current.get(part, MISSING)
        else:
            return MISSING
        if current is MISSING:
            return MISSING
    return current


def same(actual, wanted) -> bool:
    if isinstance(wanted, str) and len(wanted) > 1 and wanted.startswith("/") and wanted.endswith("/"):
        return isinstance(actual, str) and re.search(wanted[1:-1], actual) is not None
    return actual == wanted


def short(value, limit: int = 160) -> str:
    text = json.dumps(value, ensure_ascii=False) if value is not MISSING else "missing"
    return text if len(text) <= limit else text[:limit] + "..."


# ---------------------------------------------------------------- checks

def run_check(check: dict, result: dict) -> tuple[bool, str]:
    unknown = set(check) - CHECK_KEYS
    if unknown:
        raise PlanError(f"unknown check keys {sorted(unknown)}")
    text = content_text(result)
    summary = text.split("\n", 1)[0]
    if "isError" in check:
        got = bool(result.get("isError"))
        return got == check["isError"], f"isError is {str(got).lower()}" + (f": {summary[:200]}" if got else "")
    if "text" in check:
        return check["text"] in text, f"the text {'has' if check['text'] in text else 'lacks'} {check['text']!r}: {summary[:200]}"
    if "notText" in check:
        return check["notText"] not in text, f"the text {'has' if check['notText'] in text else 'lacks'} {check['notText']!r}"
    if "summaryNot" in check:
        bad = check["summaryNot"] in summary
        return not bad, f"the summary line {'repeats' if bad else 'leaves out'} {check['summaryNot']!r}: {summary[:200]}"
    if "path" not in check:
        raise PlanError(f"a check needs isError, text, notText, summaryNot or path: {short(check)}")
    value = get_path(result.get("structuredContent"), check["path"])
    where = check.get("where")
    if where is not None:
        if not isinstance(value, list):
            return False, f"{check['path']} is {short(value)}, not a list"
        value = [item for item in value if all(same(get_path(item, key), want) for key, want in where.items())]
        label = f"{check['path']} where {short(where)}"
    else:
        label = check["path"]
    if "count" in check or "min" in check or "max" in check:
        if not isinstance(value, list):
            return False, f"{label} is {short(value)}, not a list"
        n = len(value)
        ok = (n == check["count"] if "count" in check else n >= check.get("min", 0)) and n <= check.get("max", n)
        want = f"exactly {check['count']}" if "count" in check else \
            f"at least {check.get('min', 0)}" + (f" and at most {check['max']}" if "max" in check else "")
        return ok, f"{label} has {n}, want {want}"
    if "equals" in check:
        return value == check["equals"], f"{label} is {short(value)}, want {short(check['equals'])}"
    if "notEquals" in check:
        return value != check["notEquals"], f"{label} is {short(value)}, want anything else"
    if "matches" in check:
        ok = isinstance(value, str) and re.search(check["matches"], value) is not None
        return ok, f"{label} is {short(value)}, want a match for /{check['matches']}/"
    if check.get("isNull"):
        return value is None, f"{label} is {short(value)}, want null"
    if check.get("notNull"):
        return value not in (None, MISSING), f"{label} is {short(value)}, want a value"
    raise PlanError(f"the check on {check['path']} has no condition (equals, count, min, max, matches, isNull, notNull)")


# ---------------------------------------------------------------- the run

class Client:
    """One server process for the whole run, started again if it dies."""

    def __init__(self, command: str, era: str | None, timeout: float):
        self.command, self.era, self.timeout = command, era, timeout
        self.session: Session | None = None

    def call(self, tool: str, arguments: dict) -> dict:
        if self.session is None or self.session.server.proc.poll() is not None:
            self.session = Session(Server(self.command, None), self.timeout, self.era)
        return self.session.call("tools/call", {"name": tool, "arguments": arguments})

    def close(self) -> None:
        if self.session is not None and self.session.server.proc.poll() is None:
            self.session.server.close(wait=3)


def run_row(row: dict, client: Client, variables: dict[str, str]) -> dict:
    entry = {"id": row["id"], "dimension": row.get("dimension", ""), "status": "pass", "calls": []}
    for index, call in enumerate(row["calls"]):
        record = {"tool": call["tool"], "readback": bool(call.get("readback")), "checks": []}
        entry["calls"].append(record)
        try:
            arguments = fill(call.get("args", {}), variables)
            record["args"] = arguments
            result = client.call(call["tool"], arguments)
        except PlanError as problem:
            entry.update(status="error", error=f"call {index + 1} {call['tool']}: {problem}")
            return entry
        except (ProtocolError, NoAnswer) as problem:
            entry.update(status="error", error=f"call {index + 1} {call['tool']}: {problem}")
            return entry
        record["isError"] = bool(result.get("isError"))
        record["summary"] = content_text(result).split("\n", 1)[0][:300]
        for check in call.get("expect", []):
            try:
                ok, detail = run_check(fill(check, variables), result)
            except PlanError as problem:
                entry.update(status="error", error=f"call {index + 1} {call['tool']}: {problem}")
                return entry
            record["checks"].append({"ok": ok, "detail": detail})
            if not ok:
                entry["status"] = "fail"
        for name, path in call.get("save", {}).items():
            value = get_path(result.get("structuredContent"), fill(path, variables))
            if value is MISSING or value is None:
                entry.update(status="fail" if entry["status"] == "pass" else entry["status"],
                             error=f"call {index + 1} {call['tool']}: nothing at {path} to save as {name}")
                return entry
            variables[name] = str(value)
    return entry


def format_row(entry: dict) -> str:
    lines = [f"{entry['status'].upper():<5} {entry['id']}" + (f"  ({entry['dimension']})" if entry["dimension"] else "")]
    for number, call in enumerate(entry["calls"], 1):
        for check in call["checks"]:
            if not check["ok"]:
                kind = "read-back " if call["readback"] else ""
                lines.append(f"        call {number} {kind}{call['tool']}: {check['detail']}")
    if entry.get("error"):
        lines.append(f"        {entry['error']}")
    return "\n".join(lines)


# ---------------------------------------------------------------- safety and defaults

def verify_state() -> dict | None:
    try:
        run_dir = json.loads(POINTER.read_text(encoding="utf-8"))["runDir"]
        state = json.loads((Path(run_dir) / "state.json").read_text(encoding="utf-8"))
    except (OSError, KeyError, ValueError):
        return None
    return None if state.get("stoppedAt") else state


def same_origin(a: str, b: str) -> bool:
    def norm(url: str) -> tuple[str, int]:
        parts = urlsplit(url)
        host = (parts.hostname or "").replace("localhost", "127.0.0.1")
        return host, parts.port or (443 if parts.scheme == "https" else 80)
    return norm(a) == norm(b)


def default_seed_day(now: date | None = None) -> str:
    today = now or date.today()
    return (today - timedelta(days=1) if today.weekday() == 6 else today).isoformat()


def lint(matrix: dict, features: Path) -> list[str]:
    problems = []
    rows = matrix.get("rows")
    if not isinstance(rows, list) or not rows:
        return ["the matrix has no rows"]
    ids = set()
    for call in matrix.get("setup") or []:
        if call.get("tool") not in TOOLS or not call.get("save"):
            problems.append(f"setup: each call needs one of the 12 tools and a save, got {call.get('tool')!r}")
    for row in rows:
        rid = row.get("id", "")
        tool = rid.split(".", 1)[0]
        if rid in ids:
            problems.append(f"{rid}: used twice")
        ids.add(rid)
        if tool not in TOOLS:
            problems.append(f"{rid}: the id must start with one of the 12 tool names")
        calls = row.get("calls") or []
        if not calls:
            problems.append(f"{rid}: no calls")
        for call in calls:
            if call.get("tool") not in TOOLS:
                problems.append(f"{rid}: unknown tool {call.get('tool')!r}")
            if not call.get("expect") and not call.get("save"):
                problems.append(f"{rid}: a {call.get('tool')} call checks nothing")
            for check in call.get("expect", []):
                if set(check) - CHECK_KEYS:
                    problems.append(f"{rid}: unknown check keys {sorted(set(check) - CHECK_KEYS)}")
        if tool in WRITES and not any(call.get("readback") for call in calls):
            problems.append(f"{rid}: {tool} changes data, so the row needs a readback call")
    for tool in TOOLS:
        page = features / f"{tool}.md"
        if not page.exists():
            problems.append(f"features/{tool}.md is missing")
            continue
        text = page.read_text(encoding="utf-8").replace("\r\n", "\n")
        cited = set(re.findall(r"`(" + re.escape(tool) + r"\.[a-z0-9-]+)`", text))
        mine = {rid for rid in ids if rid.split(".", 1)[0] == tool}
        problems += [f"features/{tool}.md cites row {rid}, which the matrix does not have" for rid in sorted(cited - mine)]
        problems += [f"row {rid} is not cited in features/{tool}.md" for rid in sorted(mine - cited)]
        if not mine:
            problems.append(f"{tool} has no rows")
    readme = features / "README.md"
    if not readme.exists():
        problems.append("features/README.md is missing")
    else:
        text = readme.read_text(encoding="utf-8")
        problems += [f"features/README.md does not link ./{tool}.md" for tool in TOOLS if f"(./{tool}.md)" not in text]
    return problems


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--matrix", default=str(SKILL / "matrix.json"), help="matrix file (default: matrix.json)")
    parser.add_argument("--repo", default=str(SKILL.parent.parent.parent), help="checkout that holds mcp-server/")
    parser.add_argument("--server", help="command that starts the server over stdio (default: uv run in <repo>/mcp-server)")
    parser.add_argument("--api", default=os.environ.get("LOOM_API_URL", "http://127.0.0.1:8000"),
                        help="LoomAssist API the server talks to; passed to it as LOOM_API_URL")
    parser.add_argument("--era", choices=("modern", "legacy"), help="skip detection and use this protocol era")
    parser.add_argument("--seed-today", help="YYYY-MM-DD of the seeded week (default: the verify-loomassist run's)")
    parser.add_argument("--only", help="run rows whose id contains this text")
    parser.add_argument("--out", help="report JSON path (default: the verify-loomassist run's evidence folder)")
    parser.add_argument("--timeout", type=float, default=60, help="seconds to wait for each answer")
    parser.add_argument("--test-backend", action="store_true",
                        help="the API is a stand-in, not a verify-loomassist run (skips the safety check)")
    parser.add_argument("--lint", action="store_true", help="check the matrix and features/ only")
    args = parser.parse_args()

    try:
        matrix = json.loads(Path(args.matrix).read_text(encoding="utf-8"))
    except (OSError, ValueError) as problem:
        print(f"ERROR: cannot read {args.matrix}: {problem}")
        return 2
    if args.lint:
        problems = lint(matrix, SKILL / "features")
        for line in problems:
            print(f"LINT {line}")
        writes = sum(1 for row in matrix.get("rows", []) if row["id"].split(".", 1)[0] in WRITES)
        print(f"LINT: {'FAIL' if problems else 'PASS'}  {len(matrix.get('rows', []))} rows across {len(TOOLS)} tools, "
              f"{writes} write rows with a read-back")
        return 1 if problems else 0

    state = verify_state()
    if not args.test_backend:
        if state is None:
            print("ERROR: no live verify-loomassist run. Start one with "
                  "\"node .claude/skills/verify-loomassist/scripts/verify.mjs up --backend-only\", "
                  "or pass --test-backend for a stand-in API.")
            return 2
        if not same_origin(state.get("api", ""), args.api):
            print(f"ERROR: --api {args.api} is not the API of the verify-loomassist run ({state.get('api')}). "
                  "The matrix writes data, so it runs only against that run's temp database.")
            return 2
    seed_today = args.seed_today or (state or {}).get("seedToday") or default_seed_day()
    try:
        date.fromisoformat(seed_today)
    except ValueError:
        print(f"ERROR: --seed-today must be YYYY-MM-DD, got {seed_today}")
        return 2
    command = args.server
    if not command:
        mcp_dir = Path(args.repo) / "mcp-server"
        if not (mcp_dir / "loom_mcp").is_dir():
            print(f"ERROR: {mcp_dir} has no loom_mcp package. Pass --repo with a checkout that has mcp-server/.")
            return 2
        command = f"uv run --quiet --directory {shlex.quote(mcp_dir.resolve().as_posix())} python -m loom_mcp"
    os.environ["LOOM_API_URL"] = args.api

    # A var may be a plain value or {"modern": ..., "legacy": ...}, so the two eras can use different dates.
    variables = {**week_vars(seed_today), "RUN": secrets.token_hex(3), "ERA": args.era or "auto"}
    for name, value in (matrix.get("vars") or {}).items():
        variables[name] = fill(value.get(variables["ERA"], value.get("auto")) if isinstance(value, dict) else value, variables)
    rows = [row for row in matrix["rows"] if not args.only or args.only in row["id"]]
    client = Client(command, args.era, args.timeout)
    print(f"server     {command}")
    print(f"api        {args.api}")
    print(f"seed today {seed_today} (week {variables['MON']} to {variables['SUN']}), run token {variables['RUN']}")
    started = time.monotonic()
    report = {"api": args.api, "server": command, "seedToday": seed_today, "run": variables["RUN"], "rows": []}
    try:
        # setup always runs, even with --only, because rows read the ids it saves.
        if matrix.get("setup"):
            entry = run_row({"id": "setup", "calls": matrix["setup"]}, client, variables)
            report["setup"] = entry
            if entry["status"] != "pass":
                print(format_row(entry))
                print("MATRIX: FAIL  setup did not pass, so no row ran. Is the backend seeded by seed_demo.py?")
                return 1
        for row in rows:
            entry = run_row(row, client, variables)
            report["rows"].append(entry)
            print(format_row(entry), flush=True)
        report["era"] = client.session.era if client.session else args.era
    finally:
        client.close()

    entries = report["rows"]
    passed = sum(1 for e in entries if e["status"] == "pass")
    failed = sum(1 for e in entries if e["status"] == "fail")
    errors = sum(1 for e in entries if e["status"] == "error")
    checks = [c for e in entries for call in e["calls"] for c in call["checks"]]
    result = "PASS" if entries and passed == len(entries) else "FAIL"
    out = Path(args.out) if args.out else (
        Path(state["evidence"]) if state and not args.test_backend else Path(tempfile.gettempdir()) / "loom-verify"
    ) / f"mcp-matrix-{report.get('era') or 'auto'}-{datetime.now():%Y%m%d-%H%M%S}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"report     {out}")
    print(f"MATRIX: {result}  rows {passed}/{len(entries)} passed ({failed} failed, {errors} errors)  "
          f"checks {sum(c['ok'] for c in checks)}/{len(checks)} passed  era {report.get('era')}  "
          f"{time.monotonic() - started:.0f}s")
    return 0 if result == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main())
