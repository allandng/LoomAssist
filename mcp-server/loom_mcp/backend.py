"""The storage seam. `Backend` is what the tools need; `HttpBackend` is the only code that makes HTTP calls.

A later migration (for example to Supabase) replaces `HttpBackend` and nothing else.
Every `BackendError` message is written for the model to read: no stack traces, paths or URLs.
"""

from __future__ import annotations

import ipaddress
import json
import logging
from collections.abc import Callable, Iterator
from datetime import date, datetime, time
from typing import Any, Protocol, TypeVar
from urllib.parse import urlsplit

import httpx

from loom_mcp.models import (
    WEEKDAYS,
    Calendar,
    Conflict,
    DayTimes,
    Event,
    EventDraft,
    EventRows,
    Recurrence,
    SavedEvent,
    Task,
    TaskDraft,
)
from loom_mcp.timeutil import format_local, parse_stored

log = logging.getLogger("loom_mcp.backend")

PAGE = 500
MAX_PAGES = 200
CHANGE_CAP = 120.0
"""Seconds a change may take before the server stops waiting for its reply. The app finishes a change
whose caller hung up, so this bounds how long the write lock is held, not whether the change happens."""
T = TypeVar("T")

UNCONFIRMED = ("so it may still be applied. Before you call again, check with get_event, list_events, "
               "search_events or list_tasks whether it was.")


class BackendError(Exception):
    """A failure the model is told about in plain words."""


class BackendUnavailable(BackendError):
    pass


class NotFound(BackendError):
    pass


class Rejected(BackendError):
    pass


class BackendFailed(BackendError):
    pass


class Unconfirmed(BackendError):
    """A change was sent and no reply came back. It may have been applied."""


class Applied(BackendError):
    """A change LoomAssist made whose result could not be read back. The change stands, so it is not an error."""

    def __init__(self, what: str):
        super().__init__(f"{what}. The change was made; do not make it again. Check it with get_event, list_events, "
                         f"search_events or list_tasks.")


class UnreadableEvent(BackendError):
    """A stored event whose times cannot be read or used. It can still be deleted by id."""

    def __init__(self, event_id: str, repeats: bool):
        self.event_id, self.repeats = event_id, repeats
        series = " with entire_series=true" if repeats else ""
        super().__init__(f"Event {event_id} is stored with a start, end or travel time that cannot be read or used, "
                         f"so it cannot be shown or changed here. delete_event can still remove it{series}, or the user can fix its "
                         f"times in the LoomAssist app.")


class Backend(Protocol):
    def list_calendars(self) -> list[Calendar]: ...
    def list_events(self) -> EventRows: ...
    def get_event(self, event_id: str) -> Event | None: ...
    def create_event(self, draft: EventDraft) -> Event: ...
    def replace_event(self, event: Event) -> SavedEvent: ...
    def delete_event(self, event_id: str) -> bool: ...
    def skip_occurrence(self, event_id: str, day: date) -> Event: ...
    def check_conflicts(self, start: datetime, end: datetime, calendar_id: str,
                        exclude_event_id: str | None = None) -> list[Conflict]: ...
    def list_tasks(self) -> list[Task]: ...
    def create_task(self, draft: TaskDraft) -> Task: ...
    def set_task_completed(self, task_id: str, completed: bool) -> Task: ...


def loopback_url(url: str) -> str:
    """Return `url` without a trailing slash if it points at this machine. Raise ValueError otherwise."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    try:
        loopback = host == "localhost" or ipaddress.ip_address(host).is_loopback
    except ValueError:
        loopback = False
    if parts.scheme not in ("http", "https") or not loopback:
        raise ValueError(f"LOOM_API_URL must be an http URL on this machine's loopback address "
                         f"(127.0.0.1, ::1 or localhost). Got {url!r}.")
    return url.rstrip("/")


MAX_ID = 2**63 - 1
"""The largest id SQLite stores. A bigger one makes the app answer 500."""


def _id(value: str) -> int | None:
    """The API's integer id for `value`, or None when no stored row can have that id."""
    if not (value.isascii() and value.isdigit()):
        return None
    number = int(value)
    return number if number <= MAX_ID else None


def _time_of_day(value: Any) -> time | None:
    try:
        hours, minutes = str(value).split(":")[:2]
        return time(int(hours), int(minutes))
    except (ValueError, TypeError):
        return None


def _date(value: Any) -> date | None:
    if not value:
        return None
    try:
        return parse_stored(str(value)).date()
    except ValueError:
        return None


def _recurrence(raw: dict) -> Recurrence | None:
    if not raw.get("is_recurring"):
        return None
    numbers = [part.strip() for part in (raw.get("recurrence_days") or "").split(",")]
    days = tuple(WEEKDAYS[int(n)] for n in numbers if n.isdigit() and int(n) < 7)
    skipped = tuple(d for d in (_date(part) for part in (raw.get("skipped_dates") or "").split(",")) if d)
    per_day: dict = {}
    try:
        stored = json.loads(raw.get("per_day_times") or "{}")
    except ValueError:
        stored = {}
    for key, value in stored.items() if isinstance(stored, dict) else ():
        start, end = (value.get("start"), value.get("end")) if isinstance(value, dict) else (list(value) + [None, None])[:2]
        start, end = _time_of_day(start), _time_of_day(end)
        if str(key).isdigit() and int(key) < 7 and start and end:
            per_day[WEEKDAYS[int(key)]] = DayTimes(start=start, end=end)
    return Recurrence(days=days, until=_date(raw.get("recurrence_end")), skipped_dates=skipped, per_day_times=per_day)


def _event(raw: dict) -> Event:
    """Parse a stored event. Raises when the row cannot be read; `_read` is the only caller."""
    lecture = raw.get("event_type") == "lecture"
    return Event(
        id=str(raw["id"]),
        title=raw.get("title") or "",
        start=parse_stored(str(raw.get("start_time"))),
        end=parse_stored(str(raw.get("end_time"))),
        calendar_id=str(raw.get("calendar_id")),
        all_day=bool(raw.get("is_all_day")),
        description=raw.get("description") or None,
        location=raw.get("location") or None,
        repeats=_recurrence(raw),
        travel_minutes=raw.get("travel_time_minutes") or 0,
        prep_minutes=(raw.get("prep_minutes") or 0) if lecture else 0,
    )


def _read(raw: dict) -> Event | None:
    """The one place a stored event row becomes an `Event`. None when any part of it cannot be read."""
    try:
        return _event(raw)
    except Exception as problem:  # noqa: BLE001 - one bad row must never take a whole call down
        log.warning("event %s cannot be read: %s: %s", raw.get("id"), type(problem).__name__, problem)
        return None


def _task(raw: dict) -> Task:
    status = raw.get("status") if raw.get("status") in ("backlog", "doing", "done") else "backlog"
    return Task(
        id=str(raw["id"]),
        title=raw.get("note") or "",
        event_id=str(raw["event_id"]) if raw.get("event_id") else None,
        status=status,
        completed=bool(raw.get("is_complete")) or status == "done",
        priority=raw.get("priority") if raw.get("priority") in ("high", "med", "low") else "low",
        due_date=_date(raw.get("due_date")),
        estimated_minutes=raw.get("estimated_minutes"),
    )


def _event_fields(event: Event | EventDraft) -> dict:
    return {"title": event.title, "start_time": format_local(event.start), "end_time": format_local(event.end),
            "calendar_id": _id(event.calendar_id), "is_all_day": event.all_day,
            "description": event.description, "location": event.location}


def _own_not_found(response: httpx.Response) -> bool:
    """Whether a 404 is LoomAssist saying a record does not exist. Its routes answer {"detail": {"error": {...}}};
    a route it does not have, or another program on the port, answers otherwise."""
    try:
        detail = response.json().get("detail")
    except (ValueError, AttributeError):
        return False
    return isinstance(detail, dict) and isinstance(detail.get("error"), dict)


def _rejection(response: httpx.Response, change: bool) -> str:
    what = "the change" if change else "the request"
    try:
        detail = response.json().get("detail")
    except (ValueError, AttributeError):
        detail = None
    if isinstance(detail, dict):
        error = detail.get("error") if isinstance(detail.get("error"), dict) else detail
        text = error.get("detail") or error.get("code")
    elif isinstance(detail, list) and detail and isinstance(detail[0], dict):
        loc = [str(p) for p in detail[0].get("loc", []) if p != "body"]
        text = f"{'.'.join(loc)}: {detail[0].get('msg')}" if loc else detail[0].get("msg")
    else:
        text = detail if isinstance(detail, str) else None
    return f"LoomAssist refused {what}: {text}" if text else f"LoomAssist refused {what} (HTTP {response.status_code})."


class HttpBackend:
    """The LoomAssist HTTP API on loopback. Synchronous; the server calls it from worker threads."""

    def __init__(self, base_url: str, timeout: float = 10.0, transport: httpx.BaseTransport | None = None):
        self._http = httpx.Client(base_url=loopback_url(base_url), timeout=timeout, transport=transport,
                                  trust_env=False, follow_redirects=False)
        self._change_timeout = max(CHANGE_CAP, timeout)

    def _send(self, method: str, path: str, body: Any = None, params: dict | None = None,
              change: bool = False) -> httpx.Response:
        """`change` marks a request that writes. Once it is sent, a lost reply or a server error means the outcome
        is unknown."""
        timeout = self._change_timeout if change else httpx.USE_CLIENT_DEFAULT
        try:
            response = self._http.request(method, path, json=body, params=params, timeout=timeout)
        except httpx.ConnectError:
            raise BackendUnavailable("LoomAssist is not running. Ask the user to open the app, then try again.") from None
        except httpx.ConnectTimeout:
            raise BackendUnavailable("LoomAssist did not answer in time. Ask the user to check that the app "
                                     "is running, then try again.") from None
        except httpx.TimeoutException:
            if change:
                raise Unconfirmed(f"LoomAssist did not finish the change within {self._change_timeout:g} seconds, "
                                  f"{UNCONFIRMED}") from None
            raise BackendUnavailable("LoomAssist did not answer in time. Ask the user to check that the app "
                                     "is running, then try again.") from None
        except httpx.TransportError:
            if change:
                raise Unconfirmed(f"LoomAssist stopped answering during the change, {UNCONFIRMED}") from None
            raise BackendUnavailable("LoomAssist is not running. Ask the user to open the app, then try again.") from None
        if response.status_code == 404 and not _own_not_found(response):
            raise BackendUnavailable(
                f"The program answering at {str(self._http.base_url).rstrip('/')} is not LoomAssist, or not a version "
                f"of it with {method} {path} (HTTP 404). Nothing was changed. Ask the user to check that LoomAssist is "
                f"running and that LOOM_API_URL points at it.")
        if response.status_code == 404:
            raise NotFound(_rejection(response, change))
        if 400 <= response.status_code < 500:
            raise Rejected(_rejection(response, change))
        if response.status_code >= 300:
            log.error("%s %s returned HTTP %s", method, path, response.status_code)
            if change and response.status_code >= 500:
                raise Unconfirmed(f"LoomAssist returned an error (HTTP {response.status_code}) during the change, "
                                  f"{UNCONFIRMED}")
            raise BackendFailed(f"LoomAssist returned an error (HTTP {response.status_code}). Try again. "
                                f"If it keeps failing, ask the user to check the app.")
        return response

    def _call(self, method: str, path: str, body: Any = None, params: dict | None = None) -> Any:
        """A read: its parsed JSON answer."""
        try:
            return self._send(method, path, body, params).json()
        except ValueError:
            raise BackendFailed("LoomAssist sent a reply that could not be read. Try again.") from None

    def _change(self, what: str, method: str, path: str, body: Any, read: Callable[[Any], T]) -> T:
        """A write, and `read` applied to its answer. Once LoomAssist has accepted the write, a failure to read
        the answer is reported as `Applied`, never as if nothing changed."""
        response = self._send(method, path, body, change=True)
        try:
            return read(response.json())
        except Exception as problem:  # noqa: BLE001 - the change stands whatever went wrong here
            log.warning("%s %s: the answer could not be read: %s: %s", method, path, type(problem).__name__, problem)
            raise Applied(f"{what}, but its answer could not be read back") from None

    def _raw_events(self) -> Iterator[dict]:
        for page in range(MAX_PAGES):
            rows = self._call("GET", "/events/", params={"skip": page * PAGE, "limit": PAGE})
            yield from rows
            if len(rows) < PAGE:
                return

    def list_calendars(self) -> list[Calendar]:
        rows = self._call("GET", "/calendars/", params={"limit": 1000})
        return [Calendar(id=str(r["id"]), name=r.get("name") or "", color=r.get("color")) for r in rows]

    def list_events(self) -> EventRows:
        events, unreadable = [], []
        for raw in self._raw_events():
            event = _read(raw)
            if event is None:
                unreadable.append(str(raw.get("id")))
            else:
                events.append(event)
        return EventRows(events=events, unreadable=tuple(unreadable))

    def _find_raw(self, event_id: str) -> dict | None:
        return next((raw for raw in self._raw_events() if str(raw.get("id")) == event_id), None)

    def get_event(self, event_id: str) -> Event | None:
        if _id(event_id) is None:
            return None
        raw = self._find_raw(event_id)
        if raw is None:
            return None
        event = _read(raw)
        if event is None:
            raise UnreadableEvent(event_id, bool(raw.get("is_recurring")))
        return event

    def create_event(self, draft: EventDraft) -> Event:
        return self._change("LoomAssist created the event", "POST", "/events/", _event_fields(draft),
                            lambda answer: _event(answer["event"]))

    def replace_event(self, event: Event) -> SavedEvent:
        stored = self._find_raw(event.id) if _id(event.id) is not None else None
        if stored is None:
            raise NotFound(f"Event {event.id} no longer exists.")
        body = {key: value for key, value in stored.items() if key != "id"} | _event_fields(event)
        body["missed_at"] = None  # the app's editor clears a missed mark on every save
        if body.get("reminder_minutes") is None:
            # The PUT infers a reminder for null minutes unless the source is "user", which keeps them null.
            body["reminder_source"] = "user"
        return self._change(f"LoomAssist saved event {event.id}", "PUT", f"/events/{event.id}", body,
                            lambda answer: SavedEvent(event=_event(answer["event"]), dependents=tuple(
                                str(row["id"]) for row in answer.get("dependents") or ())))

    def delete_event(self, event_id: str) -> bool:
        if _id(event_id) is None:
            return False
        try:
            self._send("DELETE", f"/events/{event_id}", change=True)
        except NotFound:
            return False
        return True

    def skip_occurrence(self, event_id: str, day: date) -> Event:
        if _id(event_id) is None:
            raise NotFound(f"Event {event_id} does not exist.")
        self._send("POST", f"/events/{event_id}/skip-date", {"date": day.isoformat()}, change=True)
        what = f"LoomAssist cancelled the {day} occurrence of event {event_id}, but the event could not be read back"
        try:
            event = self.get_event(event_id)
        except Exception as problem:  # noqa: BLE001 - the date is skipped whatever went wrong here
            log.warning("event %s after skip-date: %s: %s", event_id, type(problem).__name__, problem)
            raise Applied(what) from None
        if event is None:
            raise Applied(what)
        return event

    def check_conflicts(self, start: datetime, end: datetime, calendar_id: str,
                        exclude_event_id: str | None = None) -> list[Conflict]:
        body = {"start_time": format_local(start), "end_time": format_local(end), "calendar_id": _id(calendar_id),
                "exclude_event_id": _id(exclude_event_id) if exclude_event_id else None}
        rows = self._call("POST", "/events/check-conflicts", body)["conflicts"]
        return [Conflict(event_id=str(r["id"]),
                         kind=r.get("conflict_type") if r.get("conflict_type") in ("event", "travel", "prep") else "event")
                for r in rows]

    def list_tasks(self) -> list[Task]:
        return [_task(raw) for raw in self._call("GET", "/tasks/")]

    def create_task(self, draft: TaskDraft) -> Task:
        """event_id 0 always creates a task. A real event_id returns the task already pinned to it, if any."""
        body = {"event_id": _id(draft.event_id) if draft.event_id else 0, "note": draft.title,
                "priority": draft.priority, "estimated_minutes": draft.estimated_minutes,
                "due_date": draft.due_date.isoformat() if draft.due_date else None}
        return self._change("LoomAssist created the task", "POST", "/tasks/", body, _task)

    def set_task_completed(self, task_id: str, completed: bool) -> Task:
        if _id(task_id) is None:
            raise NotFound(f"Task {task_id} does not exist.")
        body = {"is_complete": True, "status": "done"} if completed else {"is_complete": False, "status": "backlog"}
        return self._change(f"LoomAssist changed task {task_id}", "PUT", f"/tasks/{task_id}", body, _task)
