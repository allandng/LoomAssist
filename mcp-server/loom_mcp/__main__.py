"""Run the server over stdio: `python -m loom_mcp`.

Settings come from the environment:
  LOOM_API_URL      LoomAssist's API, loopback only. Default http://127.0.0.1:8000.
  LOOM_MCP_TIMEOUT  Seconds to wait for each read, and for each change before the tool
                    says it may still be applied. Default 10.
  LOOM_MCP_LOG      Log level on stderr. Default WARNING.

stdout carries protocol messages only; logs go to stderr. The server starts even
when LoomAssist is not running, and each tool says so until it is.
"""

from __future__ import annotations

import logging
import os
import sys

import anyio
from mcp.server.stdio import stdio_server

from loom_mcp.backend import HttpBackend, loopback_url
from loom_mcp.locking import ProcessLock, lock_path
from loom_mcp.server import build_server

DEFAULT_URL = "http://127.0.0.1:8000"
EXIT_CONFIG = 2


def main() -> int:
    logging.basicConfig(stream=sys.stderr, level=os.environ.get("LOOM_MCP_LOG", "WARNING").upper(),
                        format="loom-mcp %(levelname)s %(name)s: %(message)s")
    try:
        timeout = float(os.environ.get("LOOM_MCP_TIMEOUT", "10"))
        api_url = loopback_url(os.environ.get("LOOM_API_URL", DEFAULT_URL))
        backend = HttpBackend(api_url, timeout=timeout)
    except ValueError as problem:
        print(f"loom-mcp: {problem}", file=sys.stderr)
        return EXIT_CONFIG
    server = build_server(backend, write_lock=ProcessLock(lock_path(api_url)), write_wait=timeout)

    async def serve() -> None:
        async with stdio_server() as (read, write):
            await server.run(read, write, server.create_initialization_options())

    anyio.run(serve)
    return 0


if __name__ == "__main__":
    sys.exit(main())
