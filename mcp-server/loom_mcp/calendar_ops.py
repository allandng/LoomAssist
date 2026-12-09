"""Calendar logic with no I/O: list, search, find a duplicate, merge an update, find free time."""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from datetime import date, datetime, time, timedelta
from typing import Any, Literal

from loom_mcp.models import Event, EventDraft, Occurrence, Task
from loom_mcp.recurrence import Span, occurrences
from loom_mcp.timeutil import format_local, runs_straight

DESCRIPTION_LIMIT = 500
SLOT_STEP = timedelta(minutes=15)
SECOND = timedelta(seconds=1)
LONGEST_OCCURRENCE = timedelta(hours=24)
"""A repeating event's occurrence must be shorter than this. Its stored end sets where each occurrence ends."""


class ChangeError(ValueError):
    """An update the model asked for that cannot be applied. The message says what to send instead."""


def _row(event: Event, span: Span) -> Occurrence:
    description = event.description[:DESCRIPTION_LIMIT] if event.description else event.description
    return Occurrence(event_id=event.id, title=event.title, start=span[0], end=span[1], date=span[0].date(),
                      all_day=event.all_day, calendar_id=event.calendar_id, repeating=event.repeats is not None,
                      location=event.location, description=description)


def expand(events: Iterable[Event], start: datetime, end: datetime, calendar_id: str | None = None) -> list[Occurrence]:
    """Every occurrence overlapping [start, end), in time order."""
    rows = [_row(event, span)
            for event in events if calendar_id is None or event.calendar_id == calendar_id
            for span in occurrences(event, start, end)]
    return sorted(rows, key=lambda row: (row.start, row.end, row.event_id))


def matches(event: Event, query: str) -> bool:
    needle = query.casefold()
    return any(needle in field.casefold() for field in (event.title, event.description, event.location) if field)


def search(events: Iterable[Event], query: str, start: datetime, end: datetime,
           calendar_id: str | None = None) -> list[Occurrence]:
    return expand((event for event in events if matches(event, query)), start, end, calendar_id)


def find_same(events: Iterable[Event], draft: EventDraft) -> Event | None:
    """The event a repeated create_event would duplicate: same calendar and title, with an occurrence the
    calendar shows at the same start and end. A series' stored first date counts only if it is one."""
    for event in events:
        if (event.calendar_id, event.title) == (draft.calendar_id, draft.title) and (
                (draft.start, draft.end) in occurrences(event, draft.start, max(draft.end, draft.start + SECOND))):
            return event
    return None


def merge_update(event: Event, changes: Mapping[str, Any]) -> Event:
    """Apply changed fields. A new start without a new end keeps the event's duration."""
    if "start" in changes and "end" not in changes:
        changes = {**changes, "end": changes["start"] + (event.end - event.start)}
    updated = event.model_copy(update=dict(changes))
    if updated.end <= updated.start:
        raise ChangeError(f"end must be after start. The event would run from {format_local(updated.start)} "
                          f"to {format_local(updated.end)}.")
    rule = event.repeats
    if rule is not None and (updated.start, updated.end) != (event.start, event.end):
        own = [f"{day} {rule.per_day_times[day].start:%H:%M} to {rule.per_day_times[day].end:%H:%M}"
               for day in rule.days if day in rule.per_day_times]
        if own:
            raise ChangeError(
                f"Event {event.id} repeats with its own times on some weekdays ({'; '.join(own)}), and a new start "
                f"or end does not move those dates. Nothing was changed. Its times can be changed in the LoomAssist "
                f"app; its other fields can be changed here.")
    if rule is not None and updated.start.date() != event.start.date():
        first = event.start.date().isoformat()
        example = format_local(datetime.combine(event.start.date(), updated.start.time()))
        raise ChangeError(
            f"Event {event.id} repeats. Its start and end are the series' stored start and end, on {first}; they "
            f"set every occurrence's time and the date the series begins, so the date must stay {first}. "
            f"To move every occurrence to {updated.start:%H:%M}, pass start={example}.")
    if rule is not None and updated.end - updated.start >= LONGEST_OCCURRENCE:
        first = updated.start.date().isoformat()
        ending = datetime.combine(updated.start.date(), updated.end.time())
        if ending <= updated.start:
            ending += timedelta(days=1)
        advice = (f" To end every occurrence at {ending:%H:%M}, pass end={format_local(ending)}."
                  if ending - updated.start < LONGEST_OCCURRENCE else "")
        raise ChangeError(
            f"Event {event.id} repeats, and end is the series' stored end, which sets where every occurrence "
            f"ends. Its stored start is {format_local(updated.start)}, on {first}. An occurrence must be shorter "
            f"than 24 hours, so end must be before {format_local(updated.start + LONGEST_OCCURRENCE)}.{advice}")
    return updated


def _held(event: Event, start: datetime, end: datetime) -> list[Span]:
    """The spans `event` keeps busy near [start, end): each occurrence, from the start of its travel and prep."""
    lead = timedelta(minutes=event.travel_minutes + event.prep_minutes)
    return [(first - lead, last) for first, last in occurrences(event, start - timedelta(days=1),
                                                                 end + lead + timedelta(days=1))]


def _busy(events: Iterable[Event], start: datetime, end: datetime) -> list[Span]:
    return sorted(span for event in events if not event.all_day for span in _held(event, start, end))


def counts_as_busy(event: Event, start: datetime, end: datetime) -> bool:
    """Whether find_free_time counts `event` as busy anywhere in [start, end)."""
    return any(first < end and last > start for first, last in _busy([event], start, end))


_EDGES = ((datetime(1970, 1, 1), datetime(1970, 1, 1, 0, 0, 1)), (datetime(3000, 1, 1), datetime(3000, 1, 1, 0, 0, 1)))
"""Both ends of the range a tool can look at, with a day to spare. Inputs are held to 1970-01-02 to 2999-12-31."""


def usable(event: Event) -> bool:
    """Whether the calendar math runs on `event` everywhere a tool can look.

    It does not on a series that starts in year 9999 or whose occurrences run for thousands of years, or on an
    event whose travel time reaches past year 1. Each of those used to take every list and search down.
    """
    try:
        for start, end in _EDGES:
            _held(event, start, end)
    except (OverflowError, ValueError):
        return False
    return True


def _ceil_to_step(moment: datetime) -> datetime:
    rounded = moment.replace(second=0, microsecond=0)
    if rounded < moment:
        rounded += timedelta(minutes=1)
    return rounded + timedelta(minutes=-rounded.minute % 15)


def _gaps(lo: datetime, hi: datetime, busy: list[Span]) -> list[Span]:
    gaps, cursor = [], lo
    for first, last in busy:
        if last <= cursor:
            continue
        if first >= hi:
            break
        if first > cursor:
            gaps.append((cursor, first))
        cursor = max(cursor, last)
    if cursor < hi:
        gaps.append((cursor, hi))
    return gaps


def free_slots(events: Iterable[Event], start: datetime, end: datetime, *, duration: timedelta,
               day_start_hour: int, day_end_hour: int, max_slots: int, now: datetime) -> list[tuple[Span, Span]]:
    """The earliest free slot in each free gap, inside the daily hours, never before `now`, with that gap.

    Timed occurrences are busy, plus their travel and lecture prep time.
    All-day events are not busy. A slot never starts, ends or runs across a change of the clocks.
    """
    busy = _busy(events, start, end)
    start = max(start, now)
    slots: list[tuple[Span, Span]] = []
    day: date = start.date()
    while day < end.date() or (day == end.date() and end.time() > time()):
        lo = max(datetime.combine(day, time()) + timedelta(hours=day_start_hour), start)
        hi = min(datetime.combine(day, time()) + timedelta(hours=day_end_hour), end)
        for gap_start, gap_end in _gaps(lo, hi, busy):
            slot_start = _ceil_to_step(gap_start)
            while slot_start + duration <= gap_end and not runs_straight(slot_start, slot_start + duration):
                slot_start += SLOT_STEP  # never offer a time the clock skips, or a slot shorter than it looks
            if slot_start + duration <= gap_end:
                slots.append(((slot_start, slot_start + duration), (gap_start, gap_end)))
                if len(slots) == max_slots:
                    return slots
        day += timedelta(days=1)
    return slots


TaskFilter = Literal["open", "done", "all"]


def filter_tasks(tasks: Iterable[Task], status: TaskFilter) -> list[Task]:
    if status == "all":
        return list(tasks)
    want_done = status == "done"
    return [task for task in tasks if task.completed == want_done]


def find_open_task(tasks: Iterable[Task], title: str, event_id: str | None) -> Task | None:
    for task in tasks:
        if not task.completed and task.title == title and task.event_id == event_id:
            return task
    return None
