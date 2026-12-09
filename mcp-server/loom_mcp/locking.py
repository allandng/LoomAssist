"""One write at a time, across threads and across every server process that uses the same API.

A write checks the calendar, then changes it. Two Claude clients each run their own
server process, so a thread lock alone lets both pass the duplicate check and create
the same event twice. The lock file lives in the user's temp directory.
"""

from __future__ import annotations

import hashlib
import os
import sys
import tempfile
import threading
import time
from pathlib import Path


class WriteLockTimeout(Exception):
    pass


def lock_path(api_url: str) -> Path:
    name = hashlib.sha256(api_url.encode()).hexdigest()[:16]
    return Path(tempfile.gettempdir()) / f"loomassist-mcp-{name}.lock"


class ProcessLock:
    def __init__(self, path: Path, timeout: float = 30.0):
        self._path, self._timeout = path, timeout
        self._thread = threading.Lock()
        self._fd: int | None = None

    def __enter__(self) -> ProcessLock:
        if not self._thread.acquire(timeout=self._timeout):
            raise WriteLockTimeout("Another change is still running. Try again in a moment.")
        try:
            self._fd = os.open(self._path, os.O_RDWR | os.O_CREAT, 0o600)
            self._lock_file()
        except BaseException:
            self._release()
            raise
        return self

    def __exit__(self, *exc: object) -> None:
        self._release()

    def _lock_file(self) -> None:
        deadline = time.monotonic() + self._timeout
        while True:
            try:
                if sys.platform == "win32":
                    import msvcrt

                    os.lseek(self._fd, 0, os.SEEK_SET)
                    msvcrt.locking(self._fd, msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl

                    fcntl.flock(self._fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return
            except OSError:
                if time.monotonic() > deadline:
                    raise WriteLockTimeout("Another LoomAssist MCP server is still making a change. "
                                           "Try again in a moment.") from None
                time.sleep(0.02)

    def _release(self) -> None:
        if self._fd is not None:
            try:
                if sys.platform == "win32":
                    import msvcrt

                    os.lseek(self._fd, 0, os.SEEK_SET)
                    msvcrt.locking(self._fd, msvcrt.LK_UNLCK, 1)
                else:
                    import fcntl

                    fcntl.flock(self._fd, fcntl.LOCK_UN)
            except OSError:
                pass
            os.close(self._fd)
            self._fd = None
        self._thread.release()
