#!/usr/bin/env python3
# Source: allandng/askillissue, commit a82fd19, plugins/ai-eng/skills/mcp-server/scripts/mcp_probe.py. Copied unchanged below this line.
"""Drive an MCP server over stdio the way a client does, with no SDK in between.

    mcp_probe.py --server "python server.py" discover
    mcp_probe.py --server "python server.py" list --out tools.json
    mcp_probe.py --server "python server.py" call add --args '{"a": 1, "b": 2}'
    mcp_probe.py --server "python server.py" check [--call-tools]

It speaks both eras of the protocol. It first sends `server/discover` with
per-request `_meta` (revision 2026-07-28 and later). A server that answers is
modern. A server that returns some other error, or says nothing, is treated as
legacy and gets the `initialize` handshake (2025-11-25 and earlier).

`check` runs a fixed set of conformance and robustness checks and exits
nonzero if any fail. `--call-tools` also calls each tool that has required
arguments with none: a correct server rejects that before doing anything, but
only run it against a test instance.

This is a test client, not a reference implementation. The specification at
https://modelcontextprotocol.io/specification/latest is the authority, and it
changes: if this script and the spec disagree, the spec is right.

Standard library only. Python 3.11+.
"""

from __future__ import annotations

import argparse
import json
import queue
import shlex
import subprocess
import sys
import threading
import time
from pathlib import Path

MODERN = "2026-07-28"
LEGACY = "2025-11-25"
CLIENT = {"name": "mcp_probe", "version": "1.0.0"}
PREFIX = "io.modelcontextprotocol/"


class ProtocolError(Exception):
    def __init__(self, error: dict):
        super().__init__(f"{error.get('code')}: {error.get('message')}")
        self.error = error


class NoAnswer(Exception):
    pass


class Server:
    """A server subprocess and its three streams."""

    def __init__(self, command: str, cwd: str | None):
        try:
            self.proc = subprocess.Popen(shlex.split(command), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                         stderr=subprocess.PIPE, text=True, encoding="utf-8", bufsize=1, cwd=cwd)
        except OSError as error:
            sys.exit(f"cannot start the server: {error}")
        self.lines: queue.Queue[str | None] = queue.Queue()
        self.junk: list[str] = []          # stdout lines that were not JSON-RPC messages
        self.server_requests: list[dict] = []
        self.notifications: list[dict] = []
        self.stderr: list[str] = []
        self.next_id = 0
        threading.Thread(target=self._pump, args=(self.proc.stdout, self.lines.put), daemon=True).start()
        threading.Thread(target=self._pump, args=(self.proc.stderr, self._keep_stderr), daemon=True).start()

    def _pump(self, stream, sink) -> None:
        for line in stream:
            sink(line.rstrip("\n"))
        if stream is self.proc.stdout:
            sink(None)

    def _keep_stderr(self, line: str | None) -> None:
        if line is not None and len(self.stderr) < 200:
            self.stderr.append(line)

    def write_raw(self, text: str) -> None:
        try:
            self.proc.stdin.write(text + "\n")
            self.proc.stdin.flush()
        except (BrokenPipeError, OSError):
            raise NoAnswer("the server has exited") from None

    def notify(self, method: str, params: dict | None = None) -> None:
        self.write_raw(json.dumps({"jsonrpc": "2.0", "method": method, **({"params": params} if params else {})}))

    def request(self, method: str, params: dict | None, timeout: float) -> dict:
        """Send one request and return its `result`. Raises ProtocolError or NoAnswer."""
        self.next_id += 1
        request_id = self.next_id
        self.write_raw(json.dumps({"jsonrpc": "2.0", "id": request_id, "method": method, "params": params or {}}))
        deadline = time.monotonic() + timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise NoAnswer(f"no answer to {method} within {timeout:g}s")
            try:
                line = self.lines.get(timeout=remaining)
            except queue.Empty:
                raise NoAnswer(f"no answer to {method} within {timeout:g}s") from None
            if line is None:
                raise NoAnswer(f"the server exited (code {self.proc.poll()}) before answering {method}")
            if not line.strip():
                continue
            try:
                message = json.loads(line)
            except json.JSONDecodeError:
                self.junk.append(line)
                continue
            if not isinstance(message, dict) or message.get("jsonrpc") != "2.0":
                self.junk.append(line)
            elif "method" in message and "id" in message:
                self.server_requests.append(message)
            elif "method" in message:
                self.notifications.append(message)
            elif message.get("id") == request_id:
                if "error" in message:
                    raise ProtocolError(message["error"])
                return message.get("result", {})
            # A response to an earlier request that timed out: ignore it.

    def close(self, wait: float = 5.0) -> bool:
        """Close stdin and report whether the server exited by itself."""
        try:
            self.proc.stdin.close()
        except OSError:
            pass
        try:
            self.proc.wait(timeout=wait)
            return True
        except subprocess.TimeoutExpired:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                self.proc.kill()
            return False


class Session:
    """A server plus the era and version it turned out to speak."""

    def __init__(self, server: Server, timeout: float, force: str | None = None):
        self.server, self.timeout = server, timeout
        self.era, self.version = "", ""
        self.info: dict = {}
        self.capabilities: dict = {}
        self.instructions = ""
        self.supported: list[str] = []
        self.discover_result: dict = {}
        self.notes: list[str] = []
        self._detect(force)

    def meta(self, version: str | None = None) -> dict:
        return {PREFIX + "protocolVersion": version or self.version, PREFIX + "clientInfo": CLIENT,
                PREFIX + "clientCapabilities": {}}

    def call(self, method: str, params: dict | None = None, timeout: float | None = None) -> dict:
        params = dict(params or {})
        if self.era == "modern":
            params["_meta"] = self.meta()
        return self.server.request(method, params, timeout or self.timeout)

    def _discover(self, version: str) -> dict:
        return self.server.request("server/discover", {"_meta": self.meta(version)}, min(self.timeout, 10))

    def _detect(self, force: str | None) -> None:
        if force != "legacy":
            try:
                result = self._discover(MODERN)
            except ProtocolError as problem:
                code = problem.error.get("code")
                supported = (problem.error.get("data") or {}).get("supported") or []
                if isinstance(code, int) and -32099 <= code <= -32020 and supported:
                    # A modern server that does not speak our version. Do not fall back to initialize.
                    version = max(supported)
                    result = self._discover(version)
                    self._modern(result, version)
                    self.notes.append(f"the server rejected {MODERN} and offered {', '.join(supported)}")
                    return
                if force == "modern":
                    raise
                self.notes.append(f"server/discover returned {code}: treating the server as legacy")
            except NoAnswer as problem:
                if force == "modern" or self.server.proc.poll() is not None:
                    raise
                self.notes.append(f"{problem}: treating the server as legacy")
            else:
                versions = result.get("supportedVersions") or []
                self._modern(result, MODERN if MODERN in versions or not versions else max(versions))
                return
        result = self.server.request("initialize", {"protocolVersion": LEGACY, "capabilities": {}, "clientInfo": CLIENT},
                                     self.timeout)
        self.server.notify("notifications/initialized")
        self.era, self.version = "legacy", result.get("protocolVersion", LEGACY)
        self.info = result.get("serverInfo") or {}
        self.capabilities = result.get("capabilities") or {}
        self.instructions = result.get("instructions") or ""
        self.supported = [self.version]

    def _modern(self, result: dict, version: str) -> None:
        self.era, self.version, self.discover_result = "modern", version, result
        self.supported = result.get("supportedVersions") or []
        self.capabilities = result.get("capabilities") or {}
        self.instructions = result.get("instructions") or ""
        self.info = (result.get("_meta") or {}).get(PREFIX + "serverInfo") or {}

    def list_tools(self) -> tuple[list[dict], dict]:
        tools, cursor, first = [], None, {}
        for _ in range(100):
            result = self.call("tools/list", {"cursor": cursor} if cursor else {})
            first = first or result
            tools.extend(result.get("tools") or [])
            cursor = result.get("nextCursor")
            if not cursor:
                break
        return tools, first


def content_text(result: dict) -> str:
    parts = []
    for block in result.get("content") or []:
        parts.append(block.get("text", f"[{block.get('type', 'content')}]") if isinstance(block, dict) else str(block))
    return "\n".join(parts)


def load_args(value: str | None) -> dict:
    if not value:
        return {}
    text = Path(value[1:]).read_text(encoding="utf-8") if value.startswith("@") else value
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError as error:
        sys.exit(f"--args is not valid JSON: {error.msg}")
    if not isinstance(parsed, dict):
        sys.exit("--args must be a JSON object")
    return parsed


# ---------------------------------------------------------------- commands

def cmd_discover(session: Session, args) -> int:
    print(f"era           {session.era}")
    print(f"version       {session.version}" + (f"   (supports {', '.join(session.supported)})" if session.supported else ""))
    print(f"server        {session.info.get('name', '?')} {session.info.get('version', '')}".rstrip())
    print(f"capabilities  {', '.join(sorted(session.capabilities)) or 'none declared'}")
    if session.instructions:
        print(f"instructions  {session.instructions[:300]}")
    for note in session.notes:
        print(f"note          {note}")
    return 0


def cmd_list(session: Session, args) -> int:
    tools, _ = session.list_tools()
    for tool in tools:
        description = " ".join(str(tool.get("description", "")).split())
        required = (tool.get("inputSchema") or {}).get("required") or []
        print(f"{tool.get('name', '?'):<28}{len(required)} required   {description[:70]}")
    print(f"{len(tools)} tool(s), {session.era} server, protocol {session.version}")
    if args.out:
        Path(args.out).write_text(json.dumps({"tools": tools}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"written to {args.out}")
    return 0


def cmd_call(session: Session, args) -> int:
    arguments = load_args(args.args)
    seen, worst = [], 0
    for attempt in range(args.repeat):
        try:
            result = session.call("tools/call", {"name": args.name, "arguments": arguments})
        except ProtocolError as problem:
            print(f"protocol error {problem}")
            return 1
        if result.get("resultType") == "input_required":
            print("the server asked for more input (resultType input_required):")
            print(json.dumps(result.get("inputRequests"), indent=2))
            return 3
        text = content_text(result)
        seen.append(json.dumps([text, result.get("structuredContent")], sort_keys=True))
        if attempt == 0:
            print(f"isError            {bool(result.get('isError'))}")
            print(f"content            {text[:2000]}")
            if "structuredContent" in result:
                print(f"structuredContent  {json.dumps(result['structuredContent'], ensure_ascii=False)[:2000]}")
        worst = max(worst, 2 if result.get("isError") else 0)
    if args.repeat > 1:
        same = len(set(seen)) == 1
        print(f"{args.repeat} identical calls returned {'the same result' if same else str(len(set(seen))) + ' different results'}")
        print("The result alone does not prove the call is idempotent. Check the state it changed: one record, or several?")
    return worst


def cmd_check(session: Session, args) -> int:
    server = session.server
    rows: list[tuple[str, str, str]] = []

    def record(status: str, name: str, detail: str = "") -> None:
        rows.append((status, name, detail))

    modern = session.era == "modern"
    record("PASS", f"answers as a {session.era} server", f"protocol {session.version}")
    if not modern:
        record("WARN", "speaks only the handshake-based protocol",
               f"current clients send per-request _meta ({MODERN}). Upgrade the SDK, or serve both eras")

    if modern:
        result = session.discover_result
        record("PASS" if result.get("resultType") == "complete" else "FAIL", "server/discover has resultType complete",
               f"got {result.get('resultType')!r}")
        record("PASS" if session.supported else "FAIL", "server/discover lists supportedVersions")
        record("PASS" if session.info.get("name") else "WARN", "identifies itself in _meta serverInfo")
        try:
            server.request("server/discover", {"_meta": session.meta("1900-01-01")}, session.timeout)
            record("FAIL", "rejects an unsupported protocol version", "it answered a request for version 1900-01-01")
        except ProtocolError as problem:
            data = problem.error.get("data") or {}
            ok = problem.error.get("code") == -32022 and isinstance(data.get("supported"), list)
            record("PASS" if ok else "FAIL", "rejects an unsupported protocol version with -32022 and a supported list",
                   f"got {problem.error.get('code')} {json.dumps(data)[:80]}")
        except NoAnswer as problem:
            record("FAIL", "rejects an unsupported protocol version", str(problem))

    tools: list[dict] = []
    try:
        tools, first = session.list_tools()
        record("PASS", "tools/list answers", f"{len(tools)} tool(s)")
        if modern:
            record("PASS" if first.get("resultType") == "complete" else "FAIL", "tools/list has resultType complete")
            cache_ok = isinstance(first.get("ttlMs"), (int, float)) and first.get("cacheScope") in ("public", "private")
            record("PASS" if cache_ok else "FAIL", "tools/list has ttlMs and cacheScope",
                   f"ttlMs={first.get('ttlMs')!r} cacheScope={first.get('cacheScope')!r}")
        again, _ = session.list_tools()
        same_order = [t.get("name") for t in tools] == [t.get("name") for t in again]
        record("PASS" if same_order else "WARN", "tools/list returns the same order twice")
        bad_schema = [t.get("name", "?") for t in tools
                      if not isinstance(t.get("inputSchema"), dict) or t["inputSchema"].get("type") != "object"]
        record("PASS" if not bad_schema else "FAIL", "every tool has an object inputSchema", ", ".join(bad_schema[:5]))
    except (ProtocolError, NoAnswer) as problem:
        record("FAIL", "tools/list answers", str(problem))

    try:
        result = session.call("tools/call", {"name": "no_such_tool_mcp_probe", "arguments": {}})
        status = "WARN" if result.get("isError") else "FAIL"
        record(status, "an unknown tool is a protocol error", "it returned a result" + (" with isError" if result.get("isError") else ""))
    except ProtocolError as problem:
        record("PASS", "an unknown tool is a protocol error", f"code {problem.error.get('code')}")
    except NoAnswer as problem:
        record("FAIL", "an unknown tool is a protocol error", str(problem))

    try:
        session.call("mcp_probe/no_such_method")
        record("FAIL", "an unknown method is an error", "it returned a result")
    except ProtocolError as problem:
        record("PASS", "an unknown method is an error", f"code {problem.error.get('code')}")
    except NoAnswer as problem:
        record("FAIL", "an unknown method is an error", str(problem))

    if args.call_tools:
        for tool in tools:
            required = (tool.get("inputSchema") or {}).get("required") or []
            name = tool.get("name", "?")
            if not required:
                continue
            try:
                result = session.call("tools/call", {"name": name, "arguments": {}})
                record("PASS" if result.get("isError") else "FAIL", f"{name} rejects a call with no arguments",
                       "" if result.get("isError") else f"it ran without {', '.join(required)}")
            except ProtocolError as problem:
                record("PASS", f"{name} rejects a call with no arguments", f"code {problem.error.get('code')}")
            except NoAnswer as problem:
                record("FAIL", f"{name} rejects a call with no arguments", str(problem))
        try:
            server.write_raw("this line is not JSON")
            session.list_tools()
            record("PASS", "survives a line that is not JSON")
        except (ProtocolError, NoAnswer) as problem:
            record("FAIL", "survives a line that is not JSON", str(problem))

    record("PASS" if not server.junk else "FAIL", "writes only protocol messages to stdout",
           f"{len(server.junk)} other line(s), first: {server.junk[0][:80]!r}" if server.junk else "")
    if modern:
        record("PASS" if not server.server_requests else "FAIL", "sends no requests to the client",
               ", ".join(sorted({r.get("method", "?") for r in server.server_requests})))
    exited = server.close()
    record("PASS" if exited else "WARN", "exits when stdin closes", "" if exited else "it had to be terminated")

    for status, name, detail in rows:
        print(f"{status:<5} {name}" + (f"  ({detail})" if detail else ""))
    failed = sum(1 for status, _, _ in rows if status == "FAIL")
    warned = sum(1 for status, _, _ in rows if status == "WARN")
    print(f"\n{len(rows)} checks, {failed} failed, {warned} warning(s). "
          "This covers the transport and the tool list, not whether each tool does the right thing.")
    if failed and server.stderr:
        print("last lines of the server's stderr:")
        for line in server.stderr[-5:]:
            print(f"  {line}")
    return 1 if failed else 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--server", required=True, help="the command that starts the server over stdio")
    parser.add_argument("--cwd", help="directory to start it in")
    parser.add_argument("--timeout", type=float, default=30)
    parser.add_argument("--era", choices=("modern", "legacy"), help="skip detection and use this era")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("discover", help="era, version, identity and capabilities").set_defaults(run=cmd_discover)

    p = sub.add_parser("list", help="the tools the server offers")
    p.add_argument("--out", help="save the tool list as JSON, for tool_lint.py")
    p.set_defaults(run=cmd_list)

    p = sub.add_parser("call", help="call one tool")
    p.add_argument("name")
    p.add_argument("--args", help="a JSON object, or @file")
    p.add_argument("--repeat", type=int, default=1, help="send the same call this many times")
    p.set_defaults(run=cmd_call)

    p = sub.add_parser("check", help="conformance and robustness checks")
    p.add_argument("--call-tools", action="store_true",
                   help="also call tools with invalid input. Test instances only")
    p.set_defaults(run=cmd_check)

    args = parser.parse_args()
    server = Server(args.server, args.cwd)
    try:
        session = Session(server, args.timeout, args.era)
        return args.run(session, args)
    except (ProtocolError, NoAnswer) as problem:
        print(f"FAIL  the server did not complete the opening exchange: {problem}")
        for line in server.stderr[-8:]:
            print(f"  stderr: {line}")
        if server.junk:
            print(f"  stdout carried {len(server.junk)} line(s) that are not protocol messages, first: {server.junk[0][:100]!r}")
        return 1
    finally:
        if server.proc.poll() is None:
            server.close(wait=3)


if __name__ == "__main__":
    sys.exit(main())
