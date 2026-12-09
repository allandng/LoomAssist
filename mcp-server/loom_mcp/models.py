"""Domain types. The backend seam speaks these; the tools return them.

Ids are opaque strings so a backend with UUIDs fits the same interface.
Times are naive local datetimes and serialize as `YYYY-MM-DDTHH:MM:SS`.
"""

from __future__ import annotations

from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, PlainSerializer, WithJsonSchema

from loom_mcp.timeutil import format_local

LocalTime = Annotated[
    datetime,
    PlainSerializer(format_local, return_type=str),
    WithJsonSchema({"type": "string", "description": "Local time on this computer, YYYY-MM-DDTHH:MM:SS, no offset",
                    "examples": ["2026-12-11T13:00:00"]}),
]

Weekday = Literal["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]
WEEKDAYS: tuple[Weekday, ...] = ("sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday")
"""Index is the day number LoomAssist stores: 0 is Sunday, as in JavaScript's getDay()."""

TaskStatus = Literal["backlog", "doing", "done"]
Priority = Literal["high", "med", "low"]


class Frozen(BaseModel):
    model_config = ConfigDict(frozen=True)


class DayTimes(Frozen):
    start: time
    end: time


class Recurrence(Frozen):
    days: tuple[Weekday, ...]
    until: date | None = None
    skipped_dates: tuple[date, ...] = ()
    per_day_times: dict[Weekday, DayTimes] = {}


class Calendar(Frozen):
    id: str
    name: str
    color: str | None = None


class Event(Frozen):
    id: str
    title: str
    start: LocalTime
    end: LocalTime
    calendar_id: str
    all_day: bool = False
    description: str | None = None
    location: str | None = None
    repeats: Recurrence | None = None
    travel_minutes: int = 0
    prep_minutes: int = 0
    """Lecture prep time, blocked before each occurrence."""


Day = date


class Occurrence(Frozen):
    """One appearance of an event in a window. A repeating event has one per date."""

    event_id: str
    title: str
    start: LocalTime
    end: LocalTime
    date: Day
    all_day: bool
    calendar_id: str
    repeating: bool
    location: str | None = None
    description: str | None = None


class EventDraft(Frozen):
    title: str
    start: datetime
    end: datetime
    calendar_id: str
    all_day: bool = False
    description: str | None = None
    location: str | None = None


class Conflict(Frozen):
    event_id: str
    kind: Literal["event", "travel", "prep"]


class Task(Frozen):
    id: str
    title: str
    event_id: str | None = None
    status: TaskStatus = "backlog"
    completed: bool = False
    priority: Priority = "low"
    due_date: date | None = None
    estimated_minutes: int | None = None


class TaskDraft(Frozen):
    title: str
    event_id: str | None = None
    priority: Priority = "low"
    due_date: date | None = None
    estimated_minutes: int | None = None
