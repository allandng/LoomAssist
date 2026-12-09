"""Domain types. The backend seam speaks these; the tools return them.

Ids are opaque strings so a backend with UUIDs fits the same interface.
Times are naive local datetimes and serialize as `YYYY-MM-DDTHH:MM:SS`.
"""

from __future__ import annotations

from datetime import date, datetime, time
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, StringConstraints, WithJsonSchema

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


class SavedEvent(Frozen):
    """An event as saved, and the ids of events the app lists as depending on its times."""

    event: Event
    dependents: tuple[str, ...] = ()


class EventRows(Frozen):
    """Every stored event, and the ids of stored rows whose times could not be read."""

    events: list[Event]
    unreadable: tuple[str, ...] = ()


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


# ---------------------------------------------------------------- tool arguments
#
# Strict and closed: a string for a number, or an argument that does not exist,
# is an error the model reads, not something coerced or ignored.

ID_RULES = {"min_length": 1, "max_length": 64}
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
Notes = Annotated[str, StringConstraints(max_length=5000)]
Place = Annotated[str, StringConstraints(max_length=300)]


def arg(description: str, example: object, **rules: object) -> Any:
    return Field(description=description, examples=[example], **rules)


def opt(description: str, example: object, **rules: object) -> Any:
    """An optional argument. Leaving it out means "not given"; an explicit null is refused by the server."""
    return arg(description, example, default=None, **rules)


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, frozen=True)


class ListCalendarsArgs(Args):
    pass


class ListEventsArgs(Args):
    start: str = arg("Start of the window, local time. A date alone means midnight.", "2026-12-11")
    end: str = arg("End of the window, local time. A date alone means the end of that day.", "2026-12-11")
    calendar_id: str | None = opt("Only events from this calendar. Ids come from list_calendars.", "2", **ID_RULES)
    limit: int = arg("Most rows to return, 1 to 200.", 50, ge=1, le=200, default=50)


class SearchEventsArgs(Args):
    query: str = arg("Text to find in the title, description or location, ignoring case.", "dentist",
                     min_length=1, max_length=200)
    start: str | None = opt("Start of the search window. Default 30 days ago.", "2026-11-01")
    end: str | None = opt("End of the search window. Default one year from today.", "2027-06-30")
    calendar_id: str | None = opt("Only events from this calendar. Ids come from list_calendars.", "2", **ID_RULES)
    limit: int = arg("Most rows to return, 1 to 200.", 20, ge=1, le=200, default=20)


class GetEventArgs(Args):
    event_id: str = arg("Id from list_events or search_events.", "42", **ID_RULES)


class CreateEventArgs(Args):
    title: Title = arg("Event title, up to 300 characters.", "Lunch with Sam")
    start: str = arg("Start, local time. With all_day=true, the first day, as a date.", "2026-12-11T13:00:00")
    end: str = arg("End, local time, after start. With all_day=true, the last day, as a date.", "2026-12-11T14:00:00")
    calendar_id: str = arg("Calendar to add it to. Ids come from list_calendars.", "1", **ID_RULES)
    all_day: bool = arg("True for an all-day event.", False, default=False)
    description: Notes | None = opt("Notes, up to 5000 characters.", "Bring the slides.")
    location: Place | None = opt("Where it happens.", "Cafe Luna")
    allow_conflicts: bool = arg("Create it even if the slot overlaps an event in the same calendar. Set it only "
                                "when the user accepts the overlap.", False, default=False)


class UpdateEventArgs(Args):
    event_id: str = arg("Id from list_events or search_events.", "42", **ID_RULES)
    title: Title | None = opt("New title.", "Lunch with Sam and Kim")
    start: str | None = opt("New start, local time. Without end the event keeps its length.", "2026-12-11T16:00:00")
    end: str | None = opt("New end, local time.", "2026-12-11T17:00:00")
    calendar_id: str | None = opt("Move it to this calendar. Ids come from list_calendars.", "2", **ID_RULES)
    description: Notes | None = opt("New notes. An empty string clears them.", "Moved to the afternoon.")
    location: Place | None = opt("New location. An empty string clears it.", "Room 4")
    allow_conflicts: bool = arg("Move it even if the new slot overlaps an event in the same calendar.", False,
                                default=False)


class DeleteEventArgs(Args):
    event_id: str = arg("Id from list_events or search_events.", "42", **ID_RULES)
    entire_series: bool = arg("Must be true to delete a repeating event; it removes every occurrence.", False,
                              default=False)


class CancelOccurrenceArgs(Args):
    event_id: str = arg("Id of the repeating event, from list_events or search_events.", "42", **ID_RULES)
    date: str = arg("Date of the occurrence to cancel, as list_events shows it.", "2026-12-11")


class FindFreeTimeArgs(Args):
    start: str = arg("Start of the search window, local time. A date alone means midnight.", "2026-12-14")
    end: str = arg("End of the search window, at most 92 days after start. A date alone means the end of that day.",
                   "2026-12-18")
    duration_minutes: int = arg("Length of the slot in minutes, 5 to 720.", 60, ge=5, le=720, default=60)
    day_start_hour: int = arg("Earliest hour a slot may start, 0 to 23.", 9, ge=0, le=23, default=9)
    day_end_hour: int = arg("Hour by which a slot must end, 1 to 24.", 18, ge=1, le=24, default=18)
    max_slots: int = arg("Most slots to return, 1 to 20.", 5, ge=1, le=20, default=5)


class ListTasksArgs(Args):
    status: Literal["open", "done", "all"] = arg("Which tasks: open, done or all.", "open", default="open")
    limit: int = arg("Most tasks to return, 1 to 500.", 100, ge=1, le=500, default=100)


class CreateTaskArgs(Args):
    title: Title = arg("What needs doing, up to 300 characters.", "Finish the lab report")
    event_id: str | None = opt("Event to pin the task to, from list_events. Leave it out for a task with no event.",
                               "42", **ID_RULES)
    priority: Priority = arg("high, med or low.", "med", default="low")
    due_date: str | None = opt("Date the task is due.", "2026-12-18")
    estimated_minutes: int | None = opt("How long it should take, 1 to 1440 minutes.", 90, ge=1, le=1440)


class CompleteTaskArgs(Args):
    task_id: str = arg("Id from list_tasks.", "7", **ID_RULES)
    completed: bool = arg("true marks the task done, false opens it again.", True, default=True)


# ---------------------------------------------------------------- tool results


class CalendarList(Frozen):
    calendars: list[Calendar]


class EventList(Frozen):
    events: list[Occurrence]
    omitted: int
    now: LocalTime
    timezone: str
    unreadable_event_ids: list[str] = Field(default_factory=list, description=(
        "Stored events whose times could not be read. They are left out of this result; get_event says why."))


class EventWrite(Frozen):
    status: Literal["created", "already_exists", "updated", "unchanged"]
    summary: str
    event: Event | None
    """None only when the change was made but could not be read back. The summary says so."""
    also_in_this_slot: list[Occurrence]
    also_in_this_slot_omitted: int = Field(default=0, description=(
        "Other events in the slot past the 20 that also_in_this_slot shows."))
    dependents_not_moved: list[str] = Field(default_factory=list, description=(
        "Events set to follow this one's times. A move leaves them where they were."))
    unreadable_event_ids: list[str] = Field(default_factory=list, description=(
        "Stored events whose times could not be read. They are left out of this result; get_event says why."))


class EventRemoval(Frozen):
    status: Literal["deleted", "cancelled", "already_cancelled"]
    summary: str
    event: Event | None
    """None only when the event's stored times could not be read, or the change could not be read back."""
    pinned_tasks: list[Task] = []
    """Tasks still pinned to a deleted event's id. LoomAssist keeps them."""


class Slot(Frozen):
    start: LocalTime
    end: LocalTime


class EventDetail(Event):
    """One event as get_event returns it."""

    first_occurrence: Slot | None = Field(default=None, description=(
        "The first date the calendar shows this event. For a repeating event start and end are the series' stored "
        "start and end, which may fall on a date the calendar does not show; null when it shows no date at all."))


class FreeSlot(Slot):
    free_from: LocalTime = Field(description="Where the free gap this slot starts in begins, within the daily hours.")
    free_until: LocalTime = Field(description="Where that free gap ends, within the daily hours.")


class FreeTime(Frozen):
    slots: list[FreeSlot]
    now: LocalTime
    timezone: str
    unreadable_event_ids: list[str] = Field(default_factory=list, description=(
        "Stored events whose times could not be read. They are left out of this result; get_event says why."))


class TaskList(Frozen):
    tasks: list[Task]
    omitted: int


class TaskWrite(Frozen):
    status: Literal["created", "already_exists"]
    summary: str
    task: Task | None
    """None only when the task was made but could not be read back. The summary says so."""


class TaskChange(Frozen):
    summary: str
    task: Task | None
    """None only when the change was made but could not be read back. The summary says so."""
