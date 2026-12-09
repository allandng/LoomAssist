"""Expand an event into its occurrences inside a window.

A port of `toFCEvents` in frontend-ui/src/src/lib/eventUtils.ts, so the
tools see the same occurrences the calendar shows:

- A repeating event is one stored row. Its days are weekday numbers, 0 = Sunday.
- Occurrences run from the start date to `until` (inclusive), or to one year
  after the start when there is no `until`.
- Each occurrence takes the start's hour and minute and the stored duration,
  unless `per_day_times` sets that weekday's start and end.
- `skipped_dates` hide single dates.

One difference: the frontend names an occurrence by its UTC date, which is
the local date only at or west of UTC. This module uses the local date.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

from loom_mcp.models import WEEKDAYS, Event

Span = tuple[datetime, datetime]


def _overlaps(span: Span, start: datetime, end: datetime) -> bool:
    first, last = span
    if first == last:
        return start <= first < end
    return first < end and last > start


def _last_day(event: Event) -> date:
    rule = event.repeats
    if rule is not None and rule.until is not None:
        return rule.until
    try:
        return event.start.replace(year=event.start.year + 1).date()
    except ValueError:  # 29 February: JavaScript's setFullYear rolls over to 1 March.
        return date(event.start.year + 1, 3, 1)


def _weekday_name(day: date):
    return WEEKDAYS[(day.weekday() + 1) % 7]


def is_scheduled_on(event: Event, day: date) -> bool:
    """Whether a repeating event has an occurrence on `day`, ignoring skipped dates."""
    rule = event.repeats
    return (rule is not None and event.start.date() <= day <= _last_day(event)
            and _weekday_name(day) in rule.days)


def _span_on(event: Event, day: date) -> Span:
    rule = event.repeats
    times = rule.per_day_times.get(_weekday_name(day)) if rule else None
    if times is not None:
        return datetime.combine(day, times.start), datetime.combine(day, times.end)
    first = datetime.combine(day, event.start.time().replace(second=0))
    return first, first + (event.end - event.start)


def first_span(event: Event) -> Span | None:
    """The first occurrence the calendar shows, or None when it shows none. A series' stored start is not
    one when it falls on another weekday or its date is skipped."""
    rule = event.repeats
    if rule is None:
        return event.start, event.end
    if not rule.days:
        return None
    skipped = set(rule.skipped_dates)
    day, last = event.start.date(), _last_day(event)
    while day <= last:
        if _weekday_name(day) in rule.days and day not in skipped:
            return _span_on(event, day)
        day += timedelta(days=1)
    return None


def occurrences(event: Event, start: datetime, end: datetime) -> list[Span]:
    """Occurrences of `event` that overlap [start, end), in time order."""
    rule = event.repeats
    if rule is None:
        span = (event.start, event.end)
        return [span] if _overlaps(span, start, end) else []

    reach = max(event.end - event.start, timedelta()) + timedelta(days=1)
    day = max(event.start.date(), (start - reach).date())
    last = min(_last_day(event), end.date())
    skipped = set(rule.skipped_dates)
    found: list[Span] = []
    while day <= last:
        if _weekday_name(day) in rule.days and day not in skipped:
            span = _span_on(event, day)
            if _overlaps(span, start, end):
                found.append(span)
        day += timedelta(days=1)
    return found
