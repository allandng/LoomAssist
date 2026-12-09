from datetime import date, datetime, time, timedelta

import pytest

from loom_mcp import calendar_ops as ops
from loom_mcp.models import DayTimes, Event, EventDraft, Recurrence, Task


def dt(text: str) -> datetime:
    return datetime.fromisoformat(text)


def ev(id: str, start: str, end: str, title: str = "Meeting", calendar_id: str = "1", **kwargs) -> Event:
    return Event(id=id, title=title, start=dt(start), end=dt(end), calendar_id=calendar_id, **kwargs)


STANDUP = ev("7", "2026-12-07T09:00:00", "2026-12-07T09:15:00", title="Standup",
             repeats=Recurrence(days=("monday", "wednesday", "friday"), until=date(2026, 12, 31)))
DENTIST = ev("3", "2026-12-10T14:00:00", "2026-12-10T15:00:00", title="Dentist",
             location="Main St", description="Bring the insurance card")
LUNCH = ev("5", "2026-12-11T12:00:00", "2026-12-11T13:00:00", title="Lunch with Sam", calendar_id="2")
EVENTS = [STANDUP, DENTIST, LUNCH]


class TestExpand:
    def test_occurrences_in_time_order_across_events(self):
        rows = ops.expand(EVENTS, dt("2026-12-09T00:00:00"), dt("2026-12-12T00:00:00"))
        assert [(r.event_id, r.start.isoformat()) for r in rows] == [
            ("7", "2026-12-09T09:00:00"),
            ("3", "2026-12-10T14:00:00"),
            ("7", "2026-12-11T09:00:00"),
            ("5", "2026-12-11T12:00:00"),
        ]

    def test_repeating_rows_carry_their_date(self):
        rows = ops.expand([STANDUP], dt("2026-12-11T00:00:00"), dt("2026-12-12T00:00:00"))
        assert len(rows) == 1
        assert rows[0].repeating and rows[0].date == date(2026, 12, 11)

    def test_an_overnight_occurrence_is_dated_by_its_start(self):
        late = ev("9", "2026-12-11T23:00:00", "2026-12-12T01:00:00")
        [row] = ops.expand([late], dt("2026-12-11T00:00:00"), dt("2026-12-13T00:00:00"))
        assert row.date == date(2026, 12, 11)

    def test_filter_by_calendar(self):
        rows = ops.expand(EVENTS, dt("2026-12-01T00:00:00"), dt("2027-01-01T00:00:00"), calendar_id="2")
        assert [r.event_id for r in rows] == ["5"]

    def test_long_descriptions_are_cut_to_500_characters(self):
        long = ev("9", "2026-12-11T08:00:00", "2026-12-11T08:30:00", description="x" * 2000)
        [row] = ops.expand([long], dt("2026-12-11T00:00:00"), dt("2026-12-12T00:00:00"))
        assert row.description == "x" * 500


class TestSearch:
    @pytest.mark.parametrize("query", ["dentist", "DENTIST", "main st", "insurance"])
    def test_matches_title_description_and_location_ignoring_case(self, query):
        rows = ops.search(EVENTS, query, dt("2026-12-01T00:00:00"), dt("2027-01-01T00:00:00"))
        assert {r.event_id for r in rows} == {"3"}

    def test_no_match_is_empty(self):
        assert ops.search(EVENTS, "zebra", dt("2026-12-01T00:00:00"), dt("2027-01-01T00:00:00")) == []


class TestFindSame:
    def test_same_calendar_title_start_and_end(self):
        draft = EventDraft(title="Lunch with Sam", start=dt("2026-12-11T12:00:00"),
                           end=dt("2026-12-11T13:00:00"), calendar_id="2")
        assert ops.find_same(EVENTS, draft) == LUNCH

    @pytest.mark.parametrize("change", [
        {"calendar_id": "1"}, {"title": "Lunch with Kim"},
        {"start": dt("2026-12-11T12:30:00")}, {"end": dt("2026-12-11T13:30:00")},
    ])
    def test_any_difference_is_a_new_event(self, change):
        fields = dict(title="Lunch with Sam", start=dt("2026-12-11T12:00:00"),
                      end=dt("2026-12-11T13:00:00"), calendar_id="2") | change
        assert ops.find_same(EVENTS, EventDraft(**fields)) is None


    def test_a_cancelled_first_date_is_not_a_duplicate(self):
        cancelled = STANDUP.model_copy(update={"repeats": STANDUP.repeats.model_copy(
            update={"skipped_dates": (date(2026, 12, 7),)})})
        draft = EventDraft(title="Standup", start=dt("2026-12-07T09:00:00"), end=dt("2026-12-07T09:15:00"),
                           calendar_id="1")
        assert ops.find_same([cancelled], draft) is None

    def test_a_stored_first_date_off_the_weekdays_is_not_a_duplicate(self):
        gym = ev("8", "2027-03-01T18:00:00", "2027-03-01T19:00:00", title="Gym",
                 repeats=Recurrence(days=("tuesday", "thursday"), until=date(2027, 3, 31)))
        draft = EventDraft(title="Gym", start=dt("2027-03-01T18:00:00"), end=dt("2027-03-01T19:00:00"), calendar_id="1")
        assert ops.find_same([gym], draft) is None

    def test_a_later_occurrence_of_a_series_is_a_duplicate(self):
        draft = EventDraft(title="Standup", start=dt("2026-12-09T09:00:00"), end=dt("2026-12-09T09:15:00"),
                           calendar_id="1")
        assert ops.find_same(EVENTS, draft) == STANDUP


class TestMergeUpdate:
    def test_moving_the_start_keeps_the_duration(self):
        moved = ops.merge_update(DENTIST, {"start": dt("2026-12-10T16:00:00")})
        assert (moved.start, moved.end) == (dt("2026-12-10T16:00:00"), dt("2026-12-10T17:00:00"))

    def test_start_and_end_together(self):
        moved = ops.merge_update(DENTIST, {"start": dt("2026-12-10T16:00:00"), "end": dt("2026-12-10T16:30:00")})
        assert (moved.start, moved.end) == (dt("2026-12-10T16:00:00"), dt("2026-12-10T16:30:00"))

    def test_other_fields_survive(self):
        renamed = ops.merge_update(DENTIST, {"title": "Dentist (cleaning)"})
        assert renamed.title == "Dentist (cleaning)"
        assert (renamed.location, renamed.description, renamed.start) == (DENTIST.location, DENTIST.description,
                                                                          DENTIST.start)

    def test_end_before_start_is_refused(self):
        with pytest.raises(ops.ChangeError) as caught:
            ops.merge_update(DENTIST, {"end": dt("2026-12-10T13:00:00")})
        assert "end" in str(caught.value)

    def test_end_equal_to_start_is_refused(self):
        with pytest.raises(ops.ChangeError):
            ops.merge_update(DENTIST, {"end": DENTIST.start})

    def test_repeating_event_keeps_its_first_date(self):
        moved = ops.merge_update(STANDUP, {"start": dt("2026-12-07T10:00:00")})
        assert (moved.start, moved.end) == (dt("2026-12-07T10:00:00"), dt("2026-12-07T10:15:00"))

    def test_repeating_event_refuses_a_new_first_date(self):
        with pytest.raises(ops.ChangeError) as caught:
            ops.merge_update(STANDUP, {"start": dt("2026-12-09T10:00:00")})
        message = str(caught.value)
        assert "the date must stay 2026-12-07." in message and "pass start=2026-12-07T10:00:00." in message

    @pytest.mark.parametrize("end, example", [("2027-03-07T09:30:00", "end=2026-12-07T09:30:00"),
                                              ("2026-12-11T09:30:00", "end=2026-12-07T09:30:00"),
                                              ("2026-12-09T08:30:00", "end=2026-12-08T08:30:00"),
                                              ("2026-12-08T09:00:00", None)])
    def test_repeating_event_refuses_an_end_that_makes_an_occurrence_a_day_or_longer(self, end, example):
        """Before the fix an end months out was stored, and every occurrence ran for months."""
        with pytest.raises(ops.ChangeError) as caught:
            ops.merge_update(STANDUP, {"end": dt(end)})
        message = str(caught.value)
        assert "stored end" in message and "2026-12-07" in message and "24 hours" in message
        assert "end must be before 2026-12-08T09:00:00." in message
        if example:
            assert example in message
            ops.merge_update(STANDUP, {"end": dt(example.removeprefix("end="))})  # the advice is accepted
        else:
            assert "end=" not in message

    @pytest.mark.parametrize("change", [{"start": dt("2026-12-07T11:00:00")}, {"end": dt("2026-12-07T09:30:00")}])
    def test_a_series_with_its_own_times_on_a_weekday_refuses_a_new_time(self, change):
        """Before the fix Monday moved, Wednesday kept its own 14:00, and the result said the series moved."""
        seminar = STANDUP.model_copy(update={"repeats": STANDUP.repeats.model_copy(update={"per_day_times": {
            "wednesday": DayTimes(start=time(14), end=time(15))}})})
        with pytest.raises(ops.ChangeError) as caught:
            ops.merge_update(seminar, change)
        message = str(caught.value)
        assert "wednesday 14:00 to 15:00" in message and "LoomAssist app" in message

    def test_a_series_with_its_own_times_still_takes_other_changes(self):
        seminar = STANDUP.model_copy(update={"repeats": STANDUP.repeats.model_copy(update={"per_day_times": {
            "wednesday": DayTimes(start=time(14), end=time(15))}})})
        assert ops.merge_update(seminar, {"title": "Seminar", "start": seminar.start}).title == "Seminar"

    def test_repeating_event_takes_an_end_past_midnight_under_a_day(self):
        moved = ops.merge_update(STANDUP, {"end": dt("2026-12-08T08:45:00")})
        assert moved.end == dt("2026-12-08T08:45:00")


SPRING = pytest.mark.skipif(datetime(2027, 3, 14, 2, 30).astimezone().astimezone().replace(tzinfo=None)
                            == datetime(2027, 3, 14, 2, 30),
                            reason="this computer's clock does not skip 02:00 to 03:00 on 2027-03-14 (US zones do)")


@SPRING
class TestSkippedHourSlots:
    @pytest.mark.parametrize("busy_until", ["2027-03-14T02:00:00", "2027-03-14T01:30:00"])
    def test_no_slot_starts_ends_or_runs_in_the_skipped_hour(self, busy_until):
        """Before the fix 02:00 to 03:00 (or 01:30 to 02:30) was offered, a time that does not exist."""
        night = ev("9", "2027-03-14T00:00:00", busy_until)
        slots = ops.free_slots([night], dt("2027-03-14T00:00:00"), dt("2027-03-15T00:00:00"),
                               duration=timedelta(hours=1), day_start_hour=0, day_end_hour=6, max_slots=5,
                               now=dt("2027-03-01T00:00:00"))
        assert [slot for slot, _gap in slots] == [(dt("2027-03-14T03:00:00"), dt("2027-03-14T04:00:00"))]

    def test_a_slot_that_ends_at_the_gap_end_but_starts_in_the_skipped_hour_is_not_offered(self):
        """The gap 01:30 to 03:30 is an hour long on the clock face, but 02:30 to 03:30 starts at a time that
        does not exist and 01:30 to 02:30 ends at one."""
        busy = [ev("1", "2027-03-14T00:00:00", "2027-03-14T01:30:00"),
                ev("2", "2027-03-14T03:30:00", "2027-03-14T06:00:00")]
        slots = ops.free_slots(busy, dt("2027-03-14T00:00:00"), dt("2027-03-15T00:00:00"),
                               duration=timedelta(hours=1), day_start_hour=0, day_end_hour=6, max_slots=5,
                               now=dt("2027-03-01T00:00:00"))
        assert slots == []

    def test_a_slot_that_spans_the_skipped_hour_is_not_offered(self):
        slots = ops.free_slots([], dt("2027-03-14T00:00:00"), dt("2027-03-15T00:00:00"),
                               duration=timedelta(hours=3), day_start_hour=1, day_end_hour=8, max_slots=5,
                               now=dt("2027-03-01T00:00:00"))
        assert [slot for slot, _gap in slots] == [(dt("2027-03-14T03:00:00"), dt("2027-03-14T06:00:00"))]


class TestFreeSlots:
    NOW = dt("2026-12-01T08:00:00")

    def slots(self, events, start, end, **kwargs):
        options = dict(duration=timedelta(minutes=60), day_start_hour=9, day_end_hour=18, max_slots=5,
                       now=self.NOW) | kwargs
        return [(s.isoformat(), e.isoformat())
                for (s, e), _gap in ops.free_slots(events, dt(start), dt(end), **options)]

    def test_each_slot_carries_the_free_gap_it_sits_in(self):
        busy = [ev("1", "2026-12-10T09:30:00", "2026-12-10T12:00:00")]
        found = ops.free_slots(busy, dt("2026-12-10T00:00:00"), dt("2026-12-11T00:00:00"),
                               duration=timedelta(minutes=60), day_start_hour=9, day_end_hour=18, max_slots=5,
                               now=self.NOW)
        assert found == [((dt("2026-12-10T12:00:00"), dt("2026-12-10T13:00:00")),
                          (dt("2026-12-10T12:00:00"), dt("2026-12-10T18:00:00")))]

    def test_empty_day_gives_the_first_hour(self):
        assert self.slots([], "2026-12-10T00:00:00", "2026-12-11T00:00:00") == [
            ("2026-12-10T09:00:00", "2026-12-10T10:00:00")]

    def test_one_slot_per_free_gap_around_busy_time(self):
        busy = [ev("1", "2026-12-10T09:30:00", "2026-12-10T12:00:00"),
                ev("2", "2026-12-10T13:00:00", "2026-12-10T17:30:00")]
        assert self.slots(busy, "2026-12-10T00:00:00", "2026-12-11T00:00:00") == [
            ("2026-12-10T12:00:00", "2026-12-10T13:00:00")]

    def test_slots_start_on_quarter_hours(self):
        busy = [ev("1", "2026-12-10T09:00:00", "2026-12-10T10:07:00")]
        assert self.slots(busy, "2026-12-10T00:00:00", "2026-12-11T00:00:00")[0] == (
            "2026-12-10T10:15:00", "2026-12-10T11:15:00")

    def test_repeating_occurrences_are_busy(self):
        daily = ev("1", "2026-12-07T09:00:00", "2026-12-07T12:00:00",
                   repeats=Recurrence(days=("monday", "tuesday", "wednesday", "thursday", "friday")))
        assert self.slots([daily], "2026-12-10T00:00:00", "2026-12-11T00:00:00") == [
            ("2026-12-10T12:00:00", "2026-12-10T13:00:00")]

    def test_travel_and_prep_time_are_busy(self):
        # Busy from 09:30: 30 minutes prep before 30 minutes travel before 10:30.
        lecture = ev("1", "2026-12-10T10:30:00", "2026-12-10T17:00:00", travel_minutes=30, prep_minutes=30)
        assert self.slots([lecture], "2026-12-10T00:00:00", "2026-12-11T00:00:00", duration=timedelta(minutes=45)) == [
            ("2026-12-10T17:00:00", "2026-12-10T17:45:00")]

    @pytest.mark.parametrize("busy_until", ["2026-12-10T10:00:30", "2026-12-10T10:14:30"])
    def test_a_busy_end_with_seconds_rounds_up_to_the_next_quarter_hour(self, busy_until):
        busy = [ev("1", "2026-12-10T09:00:00", busy_until)]
        assert self.slots(busy, "2026-12-10T00:00:00", "2026-12-11T00:00:00")[0] == (
            "2026-12-10T10:15:00", "2026-12-10T11:15:00")

    def test_a_window_ending_mid_day_still_searches_that_day(self):
        assert self.slots([], "2026-12-10T00:00:00", "2026-12-10T12:00:00") == [
            ("2026-12-10T09:00:00", "2026-12-10T10:00:00")]

    def test_travel_longer_than_a_day_blocks_the_day_before(self):
        # Busy from 08:00 on the 10th: 26 hours of travel before a 10:00 start on the 11th.
        trip = ev("1", "2026-12-11T10:00:00", "2026-12-11T11:00:00", travel_minutes=26 * 60)
        assert self.slots([trip], "2026-12-10T00:00:00", "2026-12-11T00:00:00") == []

    def test_travel_time_alone_is_busy(self):
        lecture = ev("1", "2026-12-10T10:00:00", "2026-12-10T17:00:00", travel_minutes=30)
        assert self.slots([lecture], "2026-12-10T00:00:00", "2026-12-11T00:00:00", duration=timedelta(minutes=45)) == [
            ("2026-12-10T17:00:00", "2026-12-10T17:45:00")]

    def test_all_day_events_do_not_block(self):
        holiday = ev("1", "2026-12-10T00:00:00", "2026-12-10T23:59:59", all_day=True)
        assert self.slots([holiday], "2026-12-10T00:00:00", "2026-12-11T00:00:00")[0][0] == "2026-12-10T09:00:00"

    def test_never_in_the_past(self):
        found = self.slots([], "2026-12-01T00:00:00", "2026-12-02T00:00:00", now=dt("2026-12-01T10:20:00"))
        assert found[0] == ("2026-12-01T10:30:00", "2026-12-01T11:30:00")

    def test_stops_at_max_slots_and_spans_days(self):
        found = self.slots([], "2026-12-07T00:00:00", "2026-12-14T00:00:00", max_slots=3)
        assert [s for s, _ in found] == ["2026-12-07T09:00:00", "2026-12-08T09:00:00", "2026-12-09T09:00:00"]

    def test_a_full_day_has_no_slot(self):
        busy = [ev("1", "2026-12-10T08:00:00", "2026-12-10T19:00:00")]
        assert self.slots(busy, "2026-12-10T00:00:00", "2026-12-11T00:00:00") == []

    def test_day_end_24_reaches_midnight(self):
        busy = [ev("1", "2026-12-10T00:00:00", "2026-12-10T23:00:00")]
        assert self.slots(busy, "2026-12-10T00:00:00", "2026-12-11T00:00:00", day_start_hour=0, day_end_hour=24) == [
            ("2026-12-10T23:00:00", "2026-12-11T00:00:00")]


class TestCountsAsBusy:
    def test_busy_when_it_overlaps_the_window(self):
        assert ops.counts_as_busy(DENTIST, dt("2026-12-10T14:30:00"), dt("2026-12-10T16:00:00"))

    def test_travel_before_the_event_counts(self):
        driving = DENTIST.model_copy(update={"travel_minutes": 30})
        assert ops.counts_as_busy(driving, dt("2026-12-10T13:00:00"), dt("2026-12-10T13:45:00"))

    def test_not_busy_when_it_ends_at_the_window_start(self):
        assert not ops.counts_as_busy(DENTIST, dt("2026-12-10T15:00:00"), dt("2026-12-10T16:00:00"))

    def test_not_busy_when_it_starts_at_the_window_end(self):
        assert not ops.counts_as_busy(DENTIST, dt("2026-12-10T13:00:00"), dt("2026-12-10T14:00:00"))


class TestTasks:
    OPEN = Task(id="1", title="Write report")
    DONE = Task(id="2", title="Write report", status="done", completed=True)
    PINNED = Task(id="3", title="Prep slides", event_id="3")

    def test_find_open_task_by_title_and_event(self):
        tasks = [self.DONE, self.OPEN, self.PINNED]
        assert ops.find_open_task(tasks, "Write report", None) == self.OPEN
        assert ops.find_open_task(tasks, "Prep slides", "3") == self.PINNED
        assert ops.find_open_task(tasks, "Prep slides", None) is None

    def test_filter_by_status(self):
        tasks = [self.OPEN, self.DONE, self.PINNED]
        assert [t.id for t in ops.filter_tasks(tasks, "open")] == ["1", "3"]
        assert [t.id for t in ops.filter_tasks(tasks, "done")] == ["2"]
        assert [t.id for t in ops.filter_tasks(tasks, "all")] == ["1", "2", "3"]
