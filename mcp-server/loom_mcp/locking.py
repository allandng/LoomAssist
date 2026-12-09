from __future__ import annotations

import os
import sys
import tempfile
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit


class WriteLockTimeout(Exception):
    pass


def lock_path(api_url: str) -> Path:
    parts = urlsplit(api_url)
    port = parts.port or {"http": 80, "https": 443}.get(parts.scheme, 0)
    return Path(tempfile.gettempdir()) / f"loomassist-mcp-{port}.lock"


class ProcessLock:
    def __init__(self, path: Path | None, timeout: float = 30.0):
        self._path, self._timeout = path, timeout
        self._thread = threading.Lock()
        self._fd: int | None = None

    def __enter__(self) -> ProcessLock:
        if not self._thread.acquire(timeout=self._timeout):
            raise WriteLockTimeout("Another change is still running. Try again in a moment.")
        if self._path is None:
            return self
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
