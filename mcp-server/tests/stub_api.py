"""A small stand-in for the LoomAssist HTTP API, on a free loopback port.

It implements only the routes the MCP server calls, with the same request and
response shapes and the same rules: validation errors in the app's error shape,
the conflict check from services/scheduling/conflicts.py, and POST /tasks/ as
fixed in 52b5c11 (event_id <= 0 always creates; one task per event otherwise).

Two extra routes serve the tests: POST /__reset restores the seed data and
GET /__state returns the stored rows.

Run it alone for the probe: `python tests/stub_api.py` prints its URL, then
serves until stdin closes.
"""

from __future__ import annotations

import copy
import json
import re
import sys
import threading
import time
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

STAMP = "2026-12-01T09:00:00"

EVENT_DEFAULTS = {
    "is_recurring": False, "recurrence_days": None, "recurrence_end": None, "description": None,
    "unique_description": None, "reminder_minutes": 15, "reminder_source": "inferred", "external_uid": None,
    "timezone": "local", "is_all_day": False, "skipped_dates": None, "per_day_times": None,
    "checklist": None, "location": None, "travel_time_minutes": None, "depends_on_event_id": None,
    "depends_offset_minutes": None, "event_type": None, "prep_minutes": None, "missed_at": None,
    "last_modified": STAMP, "deleted_at": None,
}
WRITABLE = ("title", "start_time", "end_time", "calendar_id", "is_recurring", "recurrence_days", "recurrence_end",
            "description", "unique_description", "reminder_minutes", "reminder_source", "timezone", "is_all_day",
            "skipped_dates", "per_day_times", "checklist", "location", "travel_time_minutes",
            "depends_on_event_id", "depends_offset_minutes", "event_type", "prep_minutes", "missed_at")


def seed() -> dict:
    def event(id, title, start, end, calendar_id, **fields):
        return {"id": id, **EVENT_DEFAULTS, "title": title, "start_time": start, "end_time": end,
                "calendar_id": calendar_id, **fields}

    return {
        "calendars": [{"id": 1, "name": "Personal", "description": "", "color": "#6366f1"},
                      {"id": 2, "name": "Work", "description": "", "color": "#ef4444"}],
        "events": [
            event(3, "Dentist", "2026-12-10T14:00:00", "2026-12-10T15:00:00", 1, location="Main St",
                  description="Bring the insurance card", travel_time_minutes=20,
                  checklist='[{"text":"insurance card","done":false}]'),
            event(5, "Lunch with Sam", "2026-12-11T12:00:00", "2026-12-11T13:00:00", 2),
            event(7, "Standup", "2026-12-07T09:00:00", "2026-12-07T09:15:00", 2, is_recurring=True,
                  recurrence_days="1,3,5", recurrence_end="2026-12-31"),
        ],
        "tasks": [
            {"id": 20, "event_id": 0, "note": "Write report", "is_complete": False, "status": "backlog",
             "priority": "high", "due_date": "2026-12-18", "estimated_minutes": 90, "deadline": None,
             "added_at": STAMP, "last_modified": STAMP, "deleted_at": None},
        ],
        "next_id": 100,
    }


class ApiError(Exception):
    def __init__(self, status: int, code: str, detail: str):
        self.status, self.body = status, {"detail": {"error": {"code": code, "detail": detail}}}


def _local(value: str) -> datetime:
    parsed = datetime.fromisoformat(value)
    return parsed.astimezone().replace(tzinfo=None) if parsed.tzinfo else parsed


class StubApi:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.state = seed()
        self.requests: list[tuple[str, str]] = []
        self.fail_status: int | None = None
        self.garbage = False
        self.slow: dict[tuple[str, str], float] = {}
        """Seconds to wait before handling a route, like the app inferring a reminder before it commits."""
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), self._handler())
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def start(self) -> StubApi:
        self.thread.start()
        return self

    def stop(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()

    def reset(self) -> None:
        with self.lock:
            self.state = seed()
            self.requests.clear()
            self.fail_status = None
            self.garbage = False
            self.slow = {}

    def snapshot(self) -> dict:
        with self.lock:
            return copy.deepcopy(self.state)

    # ------------------------------------------------------------ rules

    def _new_id(self) -> int:
        self.state["next_id"] += 1
        return self.state["next_id"]

    def _new_event_id(self) -> int:
        """As the app's SQLite table does: one past the highest id in use, so a deleted last id comes back."""
        return max((e["id"] for e in self.state["events"]), default=0) + 1

    def _event(self, event_id: int) -> dict:
        found = next((e for e in self.state["events"] if e["id"] == event_id), None)
        if found is None:
            raise ApiError(404, "event_not_found", f"Event {event_id} not found.")
        return found

    def _validate(self, body: dict) -> None:
        for key in ("start_time", "end_time"):
            try:
                _local(str(body.get(key)))
            except ValueError:
                raise ApiError(422, "invalid_time_format", f"{key} must be an ISO 8601 datetime.") from None
        if _local(body["end_time"]) <= _local(body["start_time"]):
            raise ApiError(422, "invalid_time_range", "end_time must be after start_time.")
        if not 1970 <= _local(body["start_time"]).year <= 2100:
            raise ApiError(422, "out_of_range", "Event year must be between 1970 and 2100.")
        if not any(c["id"] == body.get("calendar_id") for c in self.state["calendars"]):
            raise ApiError(404, "calendar_not_found", f"Calendar {body.get('calendar_id')} does not exist.")

    def _conflicts(self, start: str, end: str, calendar_id: int, exclude: int | None) -> list[dict]:
        """A port of services/scheduling/conflicts.py:get_conflicts."""
        start_dt, end_dt = _local(start), _local(end)
        found = []
        for ev in self.state["events"]:
            if ev["calendar_id"] != calendar_id or (exclude and ev["id"] == exclude):
                continue
            ev_start, ev_end = _local(ev["start_time"]), _local(ev["end_time"])
            if not (ev_end <= start_dt or ev_start >= end_dt):
                found.append((ev, "event"))
                continue
            travel = ev.get("travel_time_minutes") or 0
            if travel > 0 and not (ev_start <= start_dt or ev_start - timedelta(minutes=travel) >= end_dt):
                found.append((ev, "travel"))
            if ev.get("event_type") == "lecture" and (ev.get("prep_minutes") or 0) > 0:
                prep_end = ev_start - timedelta(minutes=travel)
                if not (prep_end <= start_dt or prep_end - timedelta(minutes=ev["prep_minutes"]) >= end_dt):
                    found.append((ev, "prep"))
        return [{"id": ev["id"], "title": ev["title"], "start_time": ev["start_time"], "end_time": ev["end_time"],
                 "conflict_type": kind} for ev, kind in found]

    def route(self, method: str, path: str, query: dict, body) -> tuple[int, object]:
        events, tasks = self.state["events"], self.state["tasks"]
        if self.fail_status and not path.startswith("/__"):
            return self.fail_status, {"detail": "sqlite3.OperationalError: database is locked at C:/secret/loom.sqlite3"}
        if self.garbage and not path.startswith("/__"):
            return 200, {"unexpected": "a shape no client expects"}
        if (method, path) == ("POST", "/__reset"):
            self.state = seed()
            return 200, {"ok": True}
        if (method, path) == ("GET", "/__state"):
            return 200, self.state
        if (method, path) == ("GET", "/calendars/"):
            return 200, [c | {"events": [e for e in events if e["calendar_id"] == c["id"]]}
                         for c in self.state["calendars"]]
        if (method, path) == ("GET", "/events/"):
            skip, limit = int(query.get("skip", ["0"])[0]), int(query.get("limit", ["100"])[0])
            return 200, sorted(events, key=lambda e: e["id"])[skip:skip + limit]
        if (method, path) == ("POST", "/events/check-conflicts"):
            return 200, {"conflicts": self._conflicts(body["start_time"], body["end_time"], body["calendar_id"],
                                                      body.get("exclude_event_id"))}
        if (method, path) == ("POST", "/events/"):
            self._validate(body)
            created = {"id": self._new_event_id(), **EVENT_DEFAULTS, **{k: body[k] for k in WRITABLE if k in body}}
            events.append(created)
            return 200, {"event": created, "conflicts": []}
        if match := re.fullmatch(r"/events/(\d+)/skip-date", path):
            event = self._event(int(match[1]))
            dates = [d for d in (event.get("skipped_dates") or "").split(",") if d]
            if body["date"] not in dates:
                dates.append(body["date"])
            event["skipped_dates"] = ",".join(dates)
            return 200, {"status": "skipped", "skipped_dates": event["skipped_dates"]}
        if match := re.fullmatch(r"/events/(\d+)", path):
            event = self._event(int(match[1]))
            if method == "DELETE":
                events.remove(event)
                return 200, {"status": "deleted"}
            if method == "PUT":
                self._validate(body)
                body = dict(body)
                if body.get("reminder_minutes") is None and body.get("reminder_source") != "user":
                    body |= {"reminder_minutes": 30, "reminder_source": "inferred"}  # as routers/events.py infers
                elif body.get("reminder_minutes") is not None and body.get("reminder_source") not in ("user",
                                                                                                    "inferred"):
                    body["reminder_source"] = "user"
                event.update({k: body.get(k) for k in WRITABLE})
                dependents = [{"id": e["id"], "title": e["title"], "start_time": e["start_time"],
                               "end_time": e["end_time"]} for e in events if e.get("depends_on_event_id") == event["id"]]
                return 200, {"event": event, "conflicts": [], "dependents": dependents}
        if (method, path) == ("GET", "/tasks/"):
            return 200, tasks
        if (method, path) == ("POST", "/tasks/"):
            event_id = body.get("event_id") or 0
            if event_id > 0:
                pinned = next((t for t in tasks if t["event_id"] == event_id), None)
                if pinned is not None:
                    return 200, pinned
            task = {"id": self._new_id(), "event_id": event_id, "note": body.get("note") or "",
                    "is_complete": bool(body.get("is_complete")), "status": body.get("status") or "backlog",
                    "priority": body.get("priority") or "low", "due_date": body.get("due_date") or None,
                    "estimated_minutes": body.get("estimated_minutes"), "deadline": body.get("deadline"),
                    "added_at": STAMP, "last_modified": STAMP, "deleted_at": None}
            tasks.append(task)
            return 200, task
        if (match := re.fullmatch(r"/tasks/(\d+)", path)) and method == "PUT":
            task = next((t for t in tasks if t["id"] == int(match[1])), None)
            if task is None:
                raise ApiError(404, "task_not_found", f"Task {match[1]} not found.")
            task.update({k: v for k, v in body.items() if k in task and k != "id"})
            return 200, task
        return 404, {"detail": "Not Found"}

    def _handler(self):
        api = self

        class Handler(BaseHTTPRequestHandler):
            def _serve(self) -> None:
                parts = urlsplit(self.path)
                length = int(self.headers.get("Content-Length") or 0)
                raw = self.rfile.read(length) if length else b""
                time.sleep(api.slow.get((self.command, parts.path), 0))
                with api.lock:
                    api.requests.append((self.command, parts.path))
                    try:
                        status, payload = api.route(self.command, parts.path, parse_qs(parts.query),
                                                    json.loads(raw) if raw else None)
                    except ApiError as problem:
                        status, payload = problem.status, problem.body
                    data = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            do_GET = do_POST = do_PUT = do_DELETE = _serve

            def log_message(self, *args) -> None:
                pass

        return Handler


if __name__ == "__main__":
    stub = StubApi().start()
    print(stub.url, flush=True)
    sys.stdin.read()
    stub.stop()
