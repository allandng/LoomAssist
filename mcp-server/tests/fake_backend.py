"""An in-memory Backend with the same rules and errors as the LoomAssist API, for logic and tool tests."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from loom_mcp.backend import BackendError, NotFound, Rejected, UnreadableEvent
from loom_mcp.models import Calendar, Conflict, Event, EventDraft, EventRows, Recurrence, SavedEvent, Task, TaskDraft


class FakeBackend:
    def __init__(self) -> None:
        self.calendars: dict[str, Calendar] = {}
        self.events: dict[str, Event] = {}
        self.tasks: dict[str, Task] = {}
        self.fail_with: Exception | None = None
        self.unreadable: dict[str, bool] = {}
        """Stored rows whose times cannot be read: id to whether the row repeats."""
        self.dependents: dict[str, list[str]] = {}
        """Event id to the ids the app lists as depending on it, as its PUT answers."""
        self._next = 100

    def _new_id(self) -> str:
        self._next += 1
        return str(self._next)

    def _check(self) -> None:
        if self.fail_with is not None:
            raise self.fail_with

    # seeding helpers
    def add_calendar(self, id: str, name: str, color: str = "#6366f1") -> Calendar:
        self.calendars[id] = Calendar(id=id, name=name, color=color)
        return self.calendars[id]

    def add_event(self, id: str, title: str, start: str, end: str, calendar_id: str = "1", **kwargs) -> Event:
        self.events[id] = Event(id=id, title=title, start=datetime.fromisoformat(start),
                                end=datetime.fromisoformat(end), calendar_id=calendar_id, **kwargs)
        return self.events[id]

    def add_task(self, id: str, title: str, **kwargs) -> Task:
        self.tasks[id] = Task(id=id, title=title, **kwargs)
        return self.tasks[id]

    # Backend
    def list_calendars(self) -> list[Calendar]:
        self._check()
        return list(self.calendars.values())

    def list_events(self) -> EventRows:
        self._check()
        return EventRows(events=list(self.events.values()), unreadable=tuple(self.unreadable))

    def get_event(self, event_id: str) -> Event | None:
        self._check()
        if event_id in self.unreadable:
            raise UnreadableEvent(event_id, self.unreadable[event_id])
        return self.events.get(event_id)

    def _validate(self, start: datetime, end: datetime, calendar_id: str) -> None:
        if calendar_id not in self.calendars:
            raise NotFound(f"LoomAssist refused the change: Calendar {calendar_id} does not exist.")
        if end <= start:
            raise Rejected("LoomAssist refused the change: end_time must be after start_time.")
        if not 1970 <= start.year <= 2100:
            raise Rejected("LoomAssist refused the change: Event year must be between 1970 and 2100.")

    def create_event(self, draft: EventDraft) -> Event:
        self._check()
        self._validate(draft.start, draft.end, draft.calendar_id)
        event = Event(id=self._new_id(), **draft.model_dump())
        self.events[event.id] = event
        return event

    def replace_event(self, event: Event) -> SavedEvent:
        self._check()
        if event.id not in self.events:
            raise NotFound(f"Event {event.id} no longer exists.")
        self._validate(event.start, event.end, event.calendar_id)
        self.events[event.id] = event
        return SavedEvent(event=event, dependents=tuple(self.dependents.get(event.id, ())))

    def delete_event(self, event_id: str) -> bool:
        self._check()
        if self.unreadable.pop(event_id, None) is not None:
            return True
        return self.events.pop(event_id, None) is not None

    def skip_occurrence(self, event_id: str, day: date) -> Event:
        self._check()
        event = self.events.get(event_id)
        if event is None:
            raise NotFound(f"Event {event_id} does not exist.")
        rule = event.repeats or Recurrence(days=())
        if day not in rule.skipped_dates:
            rule = rule.model_copy(update={"skipped_dates": (*rule.skipped_dates, day)})
        self.events[event_id] = event.model_copy(update={"repeats": rule})
        return self.events[event_id]

    def check_conflicts(self, start: datetime, end: datetime, calendar_id: str,
                        exclude_event_id: str | None = None) -> list[Conflict]:
        self._check()
        found = []
        for event in self.events.values():
            if event.calendar_id != calendar_id or event.id == exclude_event_id:
                continue
            if event.start < end and event.end > start:
                found.append(Conflict(event_id=event.id, kind="event"))
            elif event.travel_minutes and event.start - timedelta(minutes=event.travel_minutes) < end <= event.start:
                found.append(Conflict(event_id=event.id, kind="travel"))
        return found

    def list_tasks(self) -> list[Task]:
        self._check()
        return list(self.tasks.values())

    def create_task(self, draft: TaskDraft) -> Task:
        self._check()
        if draft.event_id is not None:
            pinned = next((t for t in self.tasks.values() if t.event_id == draft.event_id), None)
            if pinned is not None:
                return pinned
        task = Task(id=self._new_id(), **draft.model_dump())
        self.tasks[task.id] = task
        return task

    def set_task_completed(self, task_id: str, completed: bool) -> Task:
        self._check()
        task = self.tasks.get(task_id)
        if task is None:
            raise NotFound(f"Task {task_id} does not exist.")
        task = task.model_copy(update={"completed": completed, "status": "done" if completed else "backlog"})
        self.tasks[task_id] = task
        return task


class ExplodingBackend(FakeBackend):
    """Raises something no tool anticipates, to prove crashes stay inside the server."""

    def list_calendars(self) -> list[Calendar]:
        raise RuntimeError(r"secret detail C:\Users\someone\loom.sqlite3")


__all__ = ["FakeBackend", "ExplodingBackend", "BackendError"]
