from datetime import date, datetime, time

from loom_mcp.models import DayTimes, Event, Recurrence
from loom_mcp.recurrence import first_span, is_scheduled_on, occurrences


def event(start: str, end: str, **kwargs) -> Event:
    return Event(id="42", title="Algorithms", start=datetime.fromisoformat(start),
                 end=datetime.fromisoformat(end), calendar_id="1", **kwargs)


def weekly(days, start="2024-04-25T11:00:00", end="2024-04-25T12:00:00", **kwargs) -> Event:
    return event(start, end, repeats=Recurrence(days=days, **kwargs))


WIDE = (datetime(2000, 1, 1), datetime(2100, 1, 1))


def starts(ev: Event, window=WIDE) -> list[str]:
    return [s.isoformat() for s, _ in occurrences(ev, *window)]


class TestSingleEvents:
    def test_one_occurrence_inside_the_window(self):
        ev = event("2024-04-25T11:00:00", "2024-04-25T12:00:00")
        assert occurrences(ev, datetime(2024, 4, 25), datetime(2024, 4, 26)) == [
            (datetime(2024, 4, 25, 11), datetime(2024, 4, 25, 12))]

    def test_none_outside_the_window(self):
        ev = event("2024-04-25T11:00:00", "2024-04-25T12:00:00")
        assert occurrences(ev, datetime(2024, 4, 26), datetime(2024, 4, 27)) == []

    def test_an_event_running_into_the_window_counts(self):
        ev = event("2024-04-24T23:00:00", "2024-04-25T01:00:00")
        assert len(occurrences(ev, datetime(2024, 4, 25), datetime(2024, 4, 26))) == 1

    def test_an_event_ending_exactly_at_window_start_does_not(self):
        ev = event("2024-04-24T23:00:00", "2024-04-25T00:00:00")
        assert occurrences(ev, datetime(2024, 4, 25), datetime(2024, 4, 26)) == []

    def test_an_event_starting_exactly_at_window_end_does_not(self):
        ev = event("2024-04-26T00:00:00", "2024-04-26T01:00:00")
        assert occurrences(ev, datetime(2024, 4, 25), datetime(2024, 4, 26)) == []

    def test_a_zero_length_event_at_window_start_counts(self):
        ev = event("2024-04-25T00:00:00", "2024-04-25T00:00:00")
        assert occurrences(ev, datetime(2024, 4, 25), datetime(2024, 4, 26)) == [
            (datetime(2024, 4, 25), datetime(2024, 4, 25))]

    def test_a_zero_length_event_at_window_end_does_not(self):
        ev = event("2024-04-25T00:00:00", "2024-04-25T00:00:00")
        assert occurrences(ev, datetime(2024, 4, 24), datetime(2024, 4, 25)) == []

    def test_multi_day_all_day_event_keeps_its_span(self):
        ev = event("2024-04-25T00:00:00", "2024-04-27T23:59:59", all_day=True)
        assert occurrences(ev, datetime(2024, 4, 26), datetime(2024, 4, 27)) == [
            (datetime(2024, 4, 25), datetime(2024, 4, 27, 23, 59, 59))]


class TestWeekly:
    def test_thursdays_until_an_end_date(self):
        # 2024-04-25 is a Thursday. Same case as eventUtilsPrep.test.ts.
        ev = weekly(("thursday",), until=date(2024, 5, 23))
        assert starts(ev) == ["2024-04-25T11:00:00", "2024-05-02T11:00:00", "2024-05-09T11:00:00",
                              "2024-05-16T11:00:00", "2024-05-23T11:00:00"]

    def test_skipped_date_is_hidden(self):
        ev = weekly(("thursday",), until=date(2024, 5, 9), skipped_dates=(date(2024, 5, 2),))
        assert starts(ev) == ["2024-04-25T11:00:00", "2024-05-09T11:00:00"]

    def test_per_day_times_override_the_start_time(self):
        ev = weekly(("monday",), start="2024-04-29T11:00:00", end="2024-04-29T12:00:00",
                    until=date(2024, 4, 29), per_day_times={"monday": DayTimes(start=time(8), end=time(10))})
        assert occurrences(ev, *WIDE) == [(datetime(2024, 4, 29, 8), datetime(2024, 4, 29, 10))]

    def test_occurrences_keep_time_of_day_and_duration(self):
        ev = weekly(("monday", "wednesday"), start="2024-04-29T09:15:00", end="2024-04-29T10:45:00",
                    until=date(2024, 5, 1))
        assert occurrences(ev, *WIDE) == [
            (datetime(2024, 4, 29, 9, 15), datetime(2024, 4, 29, 10, 45)),
            (datetime(2024, 5, 1, 9, 15), datetime(2024, 5, 1, 10, 45)),
        ]

    def test_nothing_before_the_series_starts(self):
        # Series starts Thursday; Monday of that week is not an occurrence.
        ev = weekly(("monday", "thursday"), until=date(2024, 4, 29))
        assert starts(ev) == ["2024-04-25T11:00:00", "2024-04-29T11:00:00"]

    def test_without_an_end_date_it_stops_one_year_after_the_start(self):
        ev = weekly(("thursday",))
        found = starts(ev)
        assert found[0] == "2024-04-25T11:00:00"
        assert found[-1] == "2025-04-24T11:00:00"
        assert len(found) == 53

    def test_leap_day_start_caps_on_the_first_of_march(self):
        ev = weekly(("saturday",), start="2020-02-29T10:00:00", end="2020-02-29T11:00:00")
        assert starts(ev)[-1] == "2021-02-27T10:00:00"

    def test_leap_day_start_includes_the_first_of_march_and_not_the_second(self):
        # 2021-03-01 is a Monday, 2021-03-02 a Tuesday.
        ev = weekly(("monday", "tuesday"), start="2020-02-29T10:00:00", end="2020-02-29T11:00:00")
        assert starts(ev)[-1] == "2021-03-01T10:00:00"

    def test_no_weekdays_means_no_occurrences(self):
        assert occurrences(weekly(()), *WIDE) == []

    def test_window_limits_the_expansion(self):
        ev = weekly(("thursday",), until=date(2024, 5, 23))
        assert starts(ev, (datetime(2024, 5, 9), datetime(2024, 5, 17))) == [
            "2024-05-09T11:00:00", "2024-05-16T11:00:00"]


class TestScheduledOn:
    def test_true_on_an_occurrence_date_even_when_skipped(self):
        ev = weekly(("thursday",), until=date(2024, 5, 9), skipped_dates=(date(2024, 5, 2),))
        assert is_scheduled_on(ev, date(2024, 5, 2))

    def test_true_on_the_first_and_the_last_date(self):
        ev = weekly(("thursday",), until=date(2024, 5, 9))
        assert is_scheduled_on(ev, date(2024, 4, 25))
        assert is_scheduled_on(ev, date(2024, 5, 9))

    def test_false_on_another_weekday(self):
        assert not is_scheduled_on(weekly(("thursday",)), date(2024, 5, 1))

    def test_false_before_the_series_or_after_its_end(self):
        ev = weekly(("thursday",), until=date(2024, 5, 9))
        assert not is_scheduled_on(ev, date(2024, 4, 18))
        assert not is_scheduled_on(ev, date(2024, 5, 16))

    def test_false_for_a_single_event(self):
        assert not is_scheduled_on(event("2024-04-25T11:00:00", "2024-04-25T12:00:00"), date(2024, 4, 25))


class TestFirstSpan:
    def test_the_only_occurrence_can_fall_on_the_end_date(self):
        # Stored start is Thursday 2024-04-25; the series repeats on Fridays and ends Friday 2024-04-26.
        ev = weekly(("friday",), until=date(2024, 4, 26))
        assert first_span(ev) == (datetime(2024, 4, 26, 11), datetime(2024, 4, 26, 12))
