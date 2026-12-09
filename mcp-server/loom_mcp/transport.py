"""Answers for requests the MCP SDK's stdio transport cannot read.

The transport validates each line before the server sees it. A line that fails, such as
a tools/call whose text holds half of a character (a lone UTF-16 surrogate, `\\ud83d`),
reaches the server only as an exception, which it logs and drops. The client then waits
for a reply that never comes. This wrapper sits on the transport's read stream: when such
a line still names a request id, it sends that request an error reply.
"""

from __future__ import annotations

import json
import logging
from typing import TYPE_CHECKING, Any

import mcp_types as types
from mcp.shared.message import SessionMessage
from pydantic import ValidationError

if TYPE_CHECKING:
    from mcp.shared._stream_protocols import ReadStream, WriteStream

log = logging.getLogger(__name__)

HALF_A_CHARACTER = ("A text value in this request holds half of a character (a lone UTF-16 surrogate such as "
                    "\\ud83d), which is not text. Nothing was run. Send whole characters, or leave the character out.")
NOT_A_REQUEST = "This request does not have the shape of a JSON-RPC request. Nothing was run."
NOT_JSON = "This request is not JSON this server can read. Nothing was run."
SURROGATES = range(0xD800, 0xE000)


def _frame(problem: ValidationError) -> dict | None:
    """The line as Python's parser reads it. A JSON error carries the raw line; a shape error carries parts of the
    parsed message, among them the whole message."""
    for error in problem.errors():
        found = error.get("input")
        if isinstance(found, (str, bytes)):
            try:
                found = json.loads(found)  # Python's parser takes a lone surrogate; the SDK's does not
            except ValueError:
                continue
        if isinstance(found, dict) and "jsonrpc" in found:
            return found
    return None


def _holds_half_a_character(value: Any) -> bool:
    if isinstance(value, str):
        return any(ord(char) in SURROGATES for char in value)
    if isinstance(value, dict):
        return any(_holds_half_a_character(key) or _holds_half_a_character(item) for key, item in value.items())
    if isinstance(value, list):
        return any(_holds_half_a_character(item) for item in value)
    return False


def unanswered(problem: Exception) -> tuple[types.RequestId, types.ErrorData] | None:
    """The id and error reply for a line that failed validation, when the line names a request."""
    if not isinstance(problem, ValidationError):
        return None
    frame = _frame(problem)
    if frame is None or frame.get("jsonrpc") != "2.0" or not isinstance(frame.get("method"), str):
        return None
    request_id = frame.get("id")
    if isinstance(request_id, bool) or not isinstance(request_id, (int, str)):
        return None  # a notification, or an id no reply could carry
    if _holds_half_a_character(frame):
        return request_id, types.ErrorData(code=types.INVALID_PARAMS, message=HALF_A_CHARACTER)
    if any(error["type"] == "json_invalid" for error in problem.errors()):
        return request_id, types.ErrorData(code=types.PARSE_ERROR, message=NOT_JSON)
    return request_id, types.ErrorData(code=types.INVALID_REQUEST, message=NOT_A_REQUEST)


class AnswerUnreadable:
    """A read stream that passes every item on, and first answers each unreadable request."""

    def __init__(self, read: ReadStream[SessionMessage | Exception], write: WriteStream[SessionMessage]):
        self._read, self._write = read, write

    @property
    def last_context(self):
        return getattr(self._read, "last_context", None)

    async def _seen(self, item: SessionMessage | Exception) -> SessionMessage | Exception:
        if isinstance(item, Exception) and (reply := unanswered(item)) is not None:
            request_id, error = reply
            log.warning("answered unreadable request %r: %s", request_id, error.message)
            await self._write.send(SessionMessage(types.JSONRPCError(jsonrpc="2.0", id=request_id, error=error)))
        return item

    async def receive(self) -> SessionMessage | Exception:
        return await self._seen(await self._read.receive())

    async def aclose(self) -> None:
        await self._read.aclose()

    def __aiter__(self) -> AnswerUnreadable:
        return self

    async def __anext__(self) -> SessionMessage | Exception:
        return await self._seen(await self._read.__anext__())

    async def __aenter__(self) -> AnswerUnreadable:
        return self

    async def __aexit__(self, *exc_info) -> None:
        await self.aclose()
