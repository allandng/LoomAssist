"""Naive local time: the only time shape LoomAssist stores.

Every stored start and end is `YYYY-MM-DDTHH:MM:SS` wall-clock time on this
machine, with no `Z` and no offset. Input from a tool may be a date, a naive
timestamp or an offset-aware one; all three become naive local here, before
anything reaches the backend.
"""

from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta

EXAMPLE = "2026-12-11 or 2026-12-11T13:00:00"
EARLIEST = datetime(1970, 1, 2)
LATEST = datetime(2999, 12, 31, 23, 59, 59)
"""Inputs must fall in this range. Every zone can convert it (Windows cannot convert before 1970 or after 3000),
and a day or an event's length can be added to it without leaving what a datetime holds."""
RANGE = "1970-01-02 to 2999-12-31"

_SHAPE = re.compile(
    r"\d{4}-\d{2}-\d{2}"
    r"(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:?\d{2})?)?",
    re.ASCII,
)


class TimeInputError(ValueError):
    """A time argument the model can fix. The message names the argument."""


def _to_local(moment: datetime) -> datetime:
    if moment.tzinfo is not None:
        moment = moment.astimezone().replace(tzinfo=None)
    return moment.replace(microsecond=0)


def parse_input(value: str, field: str) -> date | datetime:
    """A date for date-only input, else a naive local datetime, between EARLIEST and LATEST."""
    text = value.strip()
    problem = (f"{field} is not a date or time LoomAssist understands. Got {value!r}. "
               f"Use local time like {EXAMPLE}.")
    out_of_range = f"{field} is outside the dates LoomAssist handles. Got {value!r}. Use a date from {RANGE}."
    if not _SHAPE.fullmatch(text):
        raise TimeInputError(problem)
    try:
        if len(text) == 10:
            parsed: date | datetime = date.fromisoformat(text)
        else:
            parsed = _to_local(datetime.fromisoformat(text))
    except ValueError:
        raise TimeInputError(problem) from None
    except (OverflowError, OSError):  # an offset the platform cannot convert, such as 1969 on Windows
        raise TimeInputError(out_of_range) from None
    moment = parsed if isinstance(parsed, datetime) else datetime.combine(parsed, time())
    if not EARLIEST <= moment <= LATEST:
        raise TimeInputError(out_of_range)
    return parsed


def window_start(value: str, field: str) -> datetime:
    parsed = parse_input(value, field)
    return parsed if isinstance(parsed, datetime) else datetime.combine(parsed, time())


def window_end(value: str, field: str) -> datetime:
    """A date means the whole of that day, so the window ends at the next midnight."""
    parsed = parse_input(value, field)
    return parsed if isinstance(parsed, datetime) else datetime.combine(parsed + timedelta(days=1), time())


def timed(value: str, field: str, other: str = "") -> datetime:
    """`other` is the tool's way to an all-day event, if it has one, added to the error."""
    parsed = parse_input(value, field)
    if not isinstance(parsed, datetime):
        raise TimeInputError(f"{field} needs a time of day for a timed event. Got {value!r}. "
                             f"Use 2026-12-11T13:00:00{other}.")
    return parsed


def day(value: str, field: str) -> date:
    """The calendar date written in `value`. A time after it, and its offset, are ignored: a date argument names a
    day on the user's calendar, so 2026-12-11T00:00:00Z is 11 December wherever the computer is."""
    parse_input(value, field)
    return date.fromisoformat(value.strip()[:10])


def all_day_bounds(first: date, last: date) -> tuple[datetime, datetime]:
    """All-day events run from T00:00:00 on the first day to T23:59:59 on the last, as the editor stores them."""
    return datetime.combine(first, time()), datetime.combine(last, time(23, 59, 59))


def parse_stored(value: str) -> datetime:
    """Parse a time the backend stored. Tolerates a `Z` or offset from older UI drags. Raises ValueError."""
    text = value.strip()
    if len(text) == 10:
        return datetime.combine(date.fromisoformat(text), time())
    try:
        return _to_local(datetime.fromisoformat(text))
    except OverflowError:
        raise ValueError(f"time out of range: {value!r}") from None


def format_local(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%dT%H:%M:%S")


def describe(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%d %H:%M")


def zone_label(now: datetime) -> str:
    """The machine's zone name and UTC offset at `now`, e.g. `Pacific Standard Time (UTC-08:00)`."""
    aware = now.astimezone()
    offset = aware.utcoffset() or timedelta()
    sign = "-" if offset < timedelta() else "+"
    minutes = abs(int(offset.total_seconds())) // 60
    return f"{aware.tzname()} (UTC{sign}{minutes // 60:02d}:{minutes % 60:02d})"
