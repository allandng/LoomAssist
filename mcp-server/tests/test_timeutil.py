from datetime import date, datetime, timezone

import pytest

from loom_mcp import timeutil
from loom_mcp.timeutil import TimeInputError


def local_of(aware: datetime) -> datetime:
    return aware.astimezone().replace(tzinfo=None)


class TestParseInput:
    def test_date_only_stays_a_date(self):
        assert timeutil.parse_input("2026-12-11", "start") == date(2026, 12, 11)

    def test_naive_timestamp_is_local_wall_clock(self):
        assert timeutil.parse_input("2026-12-11T13:00:00", "start") == datetime(2026, 12, 11, 13, 0)

    def test_minutes_without_seconds(self):
        assert timeutil.parse_input("2026-12-11T13:05", "start") == datetime(2026, 12, 11, 13, 5)

    def test_space_separator(self):
        assert timeutil.parse_input("2026-12-11 13:05:30", "start") == datetime(2026, 12, 11, 13, 5, 30)

    def test_fractional_seconds_are_dropped(self):
        assert timeutil.parse_input("2026-12-11T13:05:30.987", "start") == datetime(2026, 12, 11, 13, 5, 30)

    def test_utc_z_becomes_naive_local(self):
        expected = local_of(datetime(2026, 12, 11, 13, 0, tzinfo=timezone.utc))
        got = timeutil.parse_input("2026-12-11T13:00:00Z", "start")
        assert got == expected
        assert got.tzinfo is None

    def test_offsets_naming_the_same_instant_agree(self):
        a = timeutil.parse_input("2026-12-11T15:00:00+02:00", "start")
        b = timeutil.parse_input("2026-12-11T13:00:00Z", "start")
        assert a == b

    @pytest.mark.parametrize("bad", [
        "", "   ", "tomorrow", "13:00", "2026/12/11", "20261211", "2026-W50-1", "2026-13-01",
        "2026-02-30", "2026-12-11T25:00", "1765400000", "2026-12-11T13:00:00 PST",
    ])
    def test_rejects_anything_else_with_a_valid_example(self, bad):
        with pytest.raises(TimeInputError) as caught:
            timeutil.parse_input(bad, "start")
        message = str(caught.value)
        assert message.startswith("start ")
        assert message.endswith("Use local time like 2026-12-11 or 2026-12-11T13:00:00.")

    @pytest.mark.parametrize("text, expected", [
        ("1970-01-02", date(1970, 1, 2)),
        ("2999-12-31", date(2999, 12, 31)),
        ("2999-12-31T23:59:59", datetime(2999, 12, 31, 23, 59, 59)),
    ])
    def test_the_first_and_last_dates_handled_are_accepted(self, text, expected):
        assert timeutil.parse_input(text, "start") == expected

    @pytest.mark.parametrize("text", ["1970-01-01", "1970-01-01T23:59:59", "3000-01-01", "3000-01-01T00:00:00"])
    def test_a_date_outside_the_range_names_the_range(self, text):
        with pytest.raises(TimeInputError) as caught:
            timeutil.parse_input(text, "start")
        message = str(caught.value)
        assert message.startswith("start ")
        assert message.endswith("Use a date from 1970-01-02 to 2999-12-31.")


SPRING = pytest.mark.skipif(datetime(2027, 3, 14, 2, 30).astimezone().astimezone().replace(tzinfo=None)
                            == datetime(2027, 3, 14, 2, 30),
                            reason="this computer's clock does not skip 02:00 to 03:00 on 2027-03-14 (US zones do)")


@SPRING
class TestSkippedHour:
    @pytest.mark.parametrize("text", ["2027-03-14T02:00:00", "2027-03-14T02:30:00", "2027-03-14T02:31:45"])
    def test_a_time_the_clock_skips_is_refused(self, text):
        with pytest.raises(TimeInputError) as caught:
            timeutil.timed(text, "start")
        message = str(caught.value)
        assert message.startswith("start ")
        assert message.endswith("on 2027-03-14 the clock skips from 02:00 to 03:00. Use a time outside that gap, "
                                "such as 2027-03-14T03:00:00.")

    @pytest.mark.parametrize("text", ["2027-03-14T01:59:00", "2027-03-14T03:00:00", "2027-11-07T01:30:00"])
    def test_times_the_clock_shows_are_kept(self, text):
        assert timeutil.timed(text, "start") == datetime.fromisoformat(text)


class TestHelpers:
    def test_window_start_of_a_date_is_midnight(self):
        assert timeutil.window_start("2026-12-11", "start") == datetime(2026, 12, 11, 0, 0)

    def test_window_end_of_a_date_covers_the_whole_day(self):
        assert timeutil.window_end("2026-12-11", "end") == datetime(2026, 12, 12, 0, 0)

    def test_window_end_of_a_timestamp_is_that_moment(self):
        assert timeutil.window_end("2026-12-11T09:30:00", "end") == datetime(2026, 12, 11, 9, 30)

    @pytest.mark.parametrize("text", ["2026-12-11T00:00:00+14:00", "2026-12-11T23:59:59-12:00", "2026-12-11T00:00:00Z",
                                      "2026-12-11 08:30", "2026-12-11"])
    def test_a_date_argument_keeps_the_date_written(self, text):
        """Before the fix a time with an offset was moved to local time first, so it could land a day off."""
        assert timeutil.day(text, "date") == date(2026, 12, 11)

    def test_timed_requires_a_time(self):
        with pytest.raises(TimeInputError) as caught:
            timeutil.timed("2026-12-11", "start")
        assert str(caught.value).startswith("start ") and str(caught.value).endswith("Use 2026-12-11T13:00:00.")

    def test_timed_accepts_a_timestamp(self):
        assert timeutil.timed("2026-12-11T13:00:00", "start") == datetime(2026, 12, 11, 13, 0)

    def test_day_of_a_timestamp_is_its_local_date(self):
        assert timeutil.day("2026-12-11T23:30:00", "date") == date(2026, 12, 11)

    @pytest.mark.parametrize("text", ["2026-12-11", "2026-12-11T00:00:00", "2026-12-11T00:00:00Z",
                                      "2026-12-11T00:00:00+05:30", "2026-12-11 00:00"])
    def test_all_day_date_takes_a_date_or_midnight(self, text):
        assert timeutil.all_day_date(text, "start", "Leave all_day out.") == date(2026, 12, 11)

    @pytest.mark.parametrize("text", ["2026-12-11T10:00:00", "2026-12-11T00:30:00", "2026-12-11T00:00:01-05:00"])
    def test_all_day_date_refuses_a_time_of_day(self, text):
        with pytest.raises(TimeInputError) as caught:
            timeutil.all_day_date(text, "start", "Leave all_day out.")
        message = str(caught.value)
        assert message.startswith("start ") and "such as 2026-12-11." in message
        assert message.endswith("has a time of day. Leave all_day out.")

    def test_all_day_bounds_match_the_editor(self):
        start, end = timeutil.all_day_bounds(date(2026, 12, 11), date(2026, 12, 12))
        assert timeutil.format_local(start) == "2026-12-11T00:00:00"
        assert timeutil.format_local(end) == "2026-12-12T23:59:59"


class TestStored:
    def test_naive_stored_value(self):
        assert timeutil.parse_stored("2026-12-11T13:00:00") == datetime(2026, 12, 11, 13, 0)

    def test_stored_z_value_from_a_ui_drag(self):
        expected = local_of(datetime(2026, 12, 11, 13, 0, tzinfo=timezone.utc))
        assert timeutil.parse_stored("2026-12-11T13:00:00.000Z") == expected

    def test_stored_date_only(self):
        assert timeutil.parse_stored("2026-12-11") == datetime(2026, 12, 11, 0, 0)

    def test_stored_garbage_raises_value_error(self):
        with pytest.raises(ValueError):
            timeutil.parse_stored("not a time")


class TestFormat:
    def test_format_local_has_no_offset_and_no_fraction(self):
        assert timeutil.format_local(datetime(2026, 12, 11, 13, 0, 0, 123456)) == "2026-12-11T13:00:00"

    def test_describe_for_summaries(self):
        assert timeutil.describe(datetime(2026, 12, 11, 13, 5)) == "2026-12-11 13:05"

    @pytest.mark.parametrize("now", [datetime(2026, 12, 11, 13, 0), datetime(2026, 7, 11, 13, 0)])
    def test_zone_label_names_the_zone_and_its_offset(self, now):
        aware = now.astimezone()
        offset = aware.strftime("%z")  # e.g. -0500
        assert timeutil.zone_label(now) == f"{aware.tzname()} (UTC{offset[:3]}:{offset[3:]})"
