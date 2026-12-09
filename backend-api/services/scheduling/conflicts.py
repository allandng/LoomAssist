"""Event-vs-event conflict detection.

Given a candidate (start, end, calendar_id), return existing events on the
same calendar that overlap — direct overlap, travel-buffer overlap, or
(for lecture events) prep-buffer overlap.

Called by event create/update routes and /events/check-conflicts. Extracted
from main.py in Stage 1 (substep 1A.2). No LLM dependency.
"""
from __future__ import annotations

from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from database import models


def parse_local(value: str) -> datetime:
    """Parse an ISO timestamp into a naive LOCAL datetime.

    Stored events are naive local strings, but clients may send offset-aware
    values ("...Z" / "+00:00"). Comparing the two raises TypeError, so convert
    aware inputs to the machine's local zone and drop tzinfo. Raises ValueError
    on unparseable input (callers already handle that).
    """
    dt = datetime.fromisoformat(value.replace("Z", "+00:00") if value.endswith("Z") else value)
    if dt.tzinfo is not None:
        dt = dt.astimezone().replace(tzinfo=None)
    return dt


def get_conflicts(
    start: str, end: str, calendar_id: int,
    exclude_event_id: int | None,
    db: Session,
) -> list[tuple]:
    """Return (event, conflict_type) for events on the same calendar that overlap
    [start, end]. conflict_type is 'event' for direct event-block overlap, or
    'travel' when the proposed window only intersects another event's travel
    buffer (the [event_start - travel_minutes, event_start) window)."""
    try:
        start_dt = parse_local(start)
        end_dt   = parse_local(end)
    except ValueError:
        return []
    candidates = (db.query(models.Event)
                  .filter(models.Event.calendar_id == calendar_id)
                  .filter(models.Event.deleted_at.is_(None))  # tombstoned rows are hidden everywhere else too
                  .all())
    conflicts: list[tuple] = []
    for ev in candidates:
        if exclude_event_id and ev.id == exclude_event_id:
            continue
        try:
            ev_start = parse_local(ev.start_time)
            ev_end   = parse_local(ev.end_time)
        except (ValueError, TypeError):
            continue
        # Direct overlap
        if not (ev_end <= start_dt or ev_start >= end_dt):
            conflicts.append((ev, "event"))
            continue
        # Travel-buffer overlap: the [ev_start - travel, ev_start) window
        travel = ev.travel_time_minutes or 0
        if travel > 0:
            buffer_start = ev_start - timedelta(minutes=travel)
            if not (ev_start <= start_dt or buffer_start >= end_dt):
                conflicts.append((ev, "travel"))
        # Prep-buffer overlap (lectures only): [ev_start - travel - prep, ev_start - travel)
        if ev.event_type == "lecture":
            prep = ev.prep_minutes or 0
            if prep > 0:
                prep_end   = ev_start - timedelta(minutes=travel)
                prep_start = prep_end  - timedelta(minutes=prep)
                if not (prep_end <= start_dt or prep_start >= end_dt):
                    conflicts.append((ev, "prep"))
    return conflicts
