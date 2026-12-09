"""Run the server over stdio: `python -m loom_mcp`.

Settings come from the environment:
  LOOM_API_URL      LoomAssist's API, loopback only. Default http://127.0.0.1:8000.
  LOOM_MCP_TIMEOUT  Seconds to wait for each read, and for each change before the tool
                    says it may still be applied. Above 0, at most 3600. Default 10.
  LOOM_MCP_LOG      Log level on stderr: DEBUG, INFO, WARNING, ERROR or CRITICAL. Default WARNING.

A setting it cannot use stops it at start with exit code 2 and one line on stderr.
On Windows a TZ variable is dropped: LoomAssist keeps the computer's local time, and
Windows' C runtime would read TZ, misreading zone names such as America/New_York.

stdout carries protocol messages only; logs go to stderr. The server starts even
when LoomAssist is not running, and each tool says so until it is.
"""

from __future__ import annotations

import ctypes
import logging
import math
import os
import sys

import anyio
from mcp.server.stdio import stdio_server

from loom_mcp.backend import HttpBackend, loopback_url
from loom_mcp.locking import ProcessLock, lock_path
from loom_mcp.server import build_server
from loom_mcp.transport import AnswerUnreadable

DEFAULT_URL = "http://127.0.0.1:8000"
EXIT_CONFIG = 2
LOG_LEVELS = ("DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL")
LONGEST_TIMEOUT = 3600.0


def _log_level(text: str) -> str:
    if text.strip().upper() not in LOG_LEVELS:
        raise ValueError(f"LOOM_MCP_LOG must be one of {', '.join(LOG_LEVELS)}. Got {text!r}.")
    return text.strip().upper()


def _timeout(text: str) -> float:
    try:
        seconds = float(text)
    except ValueError:
        seconds = math.nan
    if not 0 < seconds <= LONGEST_TIMEOUT:  # also refuses nan
        raise ValueError(f"LOOM_MCP_TIMEOUT must be a number of seconds above 0 and at most "
                         f"{LONGEST_TIMEOUT:g}. Got {text!r}.")
    return seconds


def _computer_time() -> None:
    """Make local time the computer's, as LoomAssist's is. Windows' C runtime takes TZ in place of the
    computer's zone, so it is removed and the runtime's zone read again."""
    if sys.platform != "win32" or "TZ" not in os.environ:
        return
    del os.environ["TZ"]
    try:
        ctypes.cdll.ucrtbase._tzset()
    except (OSError, AttributeError):
        raise ValueError("TZ is set, and local time could not be reset to the computer's zone. "
                         "Remove TZ from the server's environment.") from None


def main() -> int:
    try:
        _computer_time()
        level = _log_level(os.environ.get("LOOM_MCP_LOG", "WARNING"))
        timeout = _timeout(os.environ.get("LOOM_MCP_TIMEOUT", "10"))
        api_url = loopback_url(os.environ.get("LOOM_API_URL", DEFAULT_URL))
        backend = HttpBackend(api_url, timeout=timeout)
    except ValueError as problem:
        print(f"loom-mcp: {problem}", file=sys.stderr)
        return EXIT_CONFIG
    logging.basicConfig(stream=sys.stderr, level=level, format="loom-mcp %(levelname)s %(name)s: %(message)s")
    server = build_server(backend, write_lock=ProcessLock(lock_path(api_url)), write_wait=timeout)

    async def serve() -> None:
        async with stdio_server() as (read, write):
            await server.run(AnswerUnreadable(read, write), write, server.create_initialization_options())

    anyio.run(serve)
    return 0


if __name__ == "__main__":
    sys.exit(main())
