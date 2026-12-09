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
