import json
import sys
from datetime import date, datetime, time

import httpx
import pytest

from loom_mcp.backend import (
    Applied,
    BackendError,
    BackendFailed,
    BackendUnavailable,
    HttpBackend,
    NotFound,
    Rejected,
    Unconfirmed,
    UnreadableEvent,
    loopback_url,
)
from loom_mcp.models import DayTimes, Event, EventDraft, TaskDraft
from tests.stub_api import StubApi


def raw_event(id: int, **fields) -> dict:
    return {"id": id, "title": f"Event {id}", "start_time": "2026-12-11T13:00:00", "end_time": "2026-12-11T14:00:00",
            "calendar_id": 1, "is_recurring": False, "recurrence_days": None, "recurrence_end": None,
            "description": None, "location": None, "is_all_day": False, "skipped_dates": None,
            "per_day_times": None, "checklist": None, "travel_time_minutes": None, "event_type": None,
            "prep_minutes": None, "reminder_minutes": 15, "reminder_source": "user"} | fields


class FakeApi:
    """Answers like the LoomAssist API and records every request."""

    def __init__(self, events=(), tasks=(), calendars=()):
        self.events = list(events)
        self.tasks = list(tasks)
        self.calendars = list(calendars)
        self.requests: list[httpx.Request] = []
        self.override: dict[tuple[str, str], httpx.Response] = {}

    def bodies(self, method: str, path: str) -> list[dict]:
        return [json.loads(r.content) for r in self.requests if r.method == method and r.url.path == path]

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        key = (request.method, request.url.path)
        if key in self.override:
            return self.override[key]
        body = json.loads(request.content) if request.content else None
        if key == ("GET", "/events/"):
            skip, limit = int(request.url.params["skip"]), int(request.url.params["limit"])
            return httpx.Response(200, json=self.events[skip:skip + limit])
        if key == ("GET", "/calendars/"):
            return httpx.Response(200, json=self.calendars)
        if key == ("POST", "/events/"):
            created = raw_event(99, **body)
            self.events.append(created)
            return httpx.Response(200, json={"event": created, "conflicts": []})
        if request.method == "PUT" and request.url.path.startswith("/events/"):
            event_id = int(request.url.path.split("/")[2])
            return httpx.Response(200, json={"event": {"id": event_id, **body}, "conflicts": [], "dependents": []})
        if request.method == "DELETE" and request.url.path.startswith("/events/"):
            event_id = int(request.url.path.split("/")[2])
            if not any(e["id"] == event_id for e in self.events):
                return httpx.Response(404, json={"detail": {"error": {"code": "not_found", "detail": "Event not found"}}})
            self.events = [e for e in self.events if e["id"] != event_id]
            return httpx.Response(200, json={"status": "success"})
        if request.url.path.endswith("/skip-date"):
            event_id = int(request.url.path.split("/")[2])
            for e in self.events:
                if e["id"] == event_id:
                    e["skipped_dates"] = ",".join(filter(None, [e["skipped_dates"], body["date"]]))
                    return httpx.Response(200, json={"status": "success", "skipped_dates": e["skipped_dates"]})
            return httpx.Response(404, json={"detail": {"error": {"code": "not_found", "detail": "Event not found"}}})
        if key == ("POST", "/events/check-conflicts"):
            return httpx.Response(200, json={"conflicts": [{"id": 4, "title": "Busy", "conflict_type": "travel"}]})
        if key == ("GET", "/tasks/"):
            return httpx.Response(200, json=self.tasks)
        if key == ("POST", "/tasks/"):
            # As fixed in 52b5c11: event_id <= 0 always creates; due_date is stored.
            event_id = body.get("event_id") or 0
            pinned = next((t for t in self.tasks if event_id > 0 and t["event_id"] == event_id), None)
            if pinned:
                return httpx.Response(200, json=pinned)
            created = {"id": 50 + len(self.tasks), "event_id": event_id, "note": body["note"], "is_complete": False,
                       "status": "backlog", "priority": body.get("priority") or "low",
                       "due_date": body.get("due_date") or None,
                       "estimated_minutes": body.get("estimated_minutes"), "deadline": None}
            self.tasks.append(created)
            return httpx.Response(200, json=created)
        if request.method == "PUT" and request.url.path.startswith("/tasks/"):
            task_id = int(request.url.path.split("/")[2])
            for t in self.tasks:
                if t["id"] == task_id:
                    t.update(body)
                    return httpx.Response(200, json=t)
            return httpx.Response(404, json={"detail": {"error": {"code": "task_not_found", "detail": "missing"}}})
        return httpx.Response(500, json={"detail": "unrouted"})


def backend_for(api: FakeApi) -> HttpBackend:
    return HttpBackend("http://127.0.0.1:8000", transport=httpx.MockTransport(api))


class TestReadEvents:
    def test_pages_through_every_event(self):
        api = FakeApi(events=[raw_event(i) for i in range(1, 503)])
        events = backend_for(api).list_events().events
        assert len(events) == 502
        assert [(r.url.params["skip"], r.url.params["limit"]) for r in api.requests] == [("0", "500"), ("500", "500")]

    def test_parses_a_single_event(self):
        api = FakeApi(events=[raw_event(3, title="Dentist", description="", location="Main St",
                                        travel_time_minutes=20)])
        [event] = backend_for(api).list_events().events
        assert event == Event(id="3", title="Dentist", start=datetime(2026, 12, 11, 13), end=datetime(2026, 12, 11, 14),
                              calendar_id="1", location="Main St", travel_minutes=20)

    def test_parses_a_repeating_event(self):
        api = FakeApi(events=[raw_event(
            7, is_recurring=True, recurrence_days="1,3,9,x", recurrence_end="2026-12-31",
            skipped_dates="2026-12-14,bad", per_day_times=json.dumps({"1": {"start": "08:00", "end": "09:30"},
                                                                      "3": ["10:00", "11:00"]}))])
        [event] = backend_for(api).list_events().events
        assert event.repeats.days == ("monday", "wednesday")
        assert event.repeats.until == date(2026, 12, 31)
        assert event.repeats.skipped_dates == (date(2026, 12, 14),)
        assert event.repeats.per_day_times == {"monday": DayTimes(start=time(8), end=time(9, 30)),
                                               "wednesday": DayTimes(start=time(10), end=time(11))}

    def test_prep_time_counts_only_for_lectures(self):
        api = FakeApi(events=[raw_event(1, event_type="lecture", prep_minutes=15),
                              raw_event(2, event_type="lab", prep_minutes=15)])
        assert [e.prep_minutes for e in backend_for(api).list_events().events] == [15, 0]

    def test_a_stored_z_timestamp_reads_as_local(self):
        api = FakeApi(events=[raw_event(1, start_time="2026-12-11T18:00:00.000Z", end_time="2026-12-11T19:00:00Z")])
        [event] = backend_for(api).list_events().events
        expected = datetime.fromisoformat("2026-12-11T18:00:00+00:00").astimezone().replace(tzinfo=None)
        assert event.start == expected

    def test_rows_that_cannot_be_read_are_counted_by_id_and_the_rest_still_list(self):
        api = FakeApi(events=[raw_event(1, start_time="garbage"), raw_event(2),
                              raw_event(3, end_time="2026-12-11T24:00:00"),
                              raw_event(4, start_time="0001-01-01T00:00:00+05:00"),  # converts to year 0
                              raw_event(5, start_time=None), raw_event(6, start_time={"at": 9}),
                              raw_event(7, is_recurring=True, recurrence_days="1", per_day_times=[1, 2])])
        rows = backend_for(api).list_events()
        assert [e.id for e in rows.events] == ["2"]
        assert rows.unreadable == ("1", "3", "4", "5", "6", "7")

    @pytest.mark.skipif(sys.platform != "win32", reason="Windows cannot convert an aware time before 1970")
    def test_an_aware_time_before_1970_is_unreadable_on_windows(self):
        """An ICS import stores the offset. Before the fix, astimezone raised OSError and ten tools failed."""
        api = FakeApi(events=[raw_event(1, start_time="1969-07-20T20:17:00+00:00",
                                        end_time="1969-07-20T21:17:00+00:00"), raw_event(2)])
        rows = backend_for(api).list_events()
        assert [e.id for e in rows.events] == ["2"] and rows.unreadable == ("1",)

    def test_get_event_on_an_unreadable_row_says_its_times_cannot_be_read(self):
        api = FakeApi(events=[raw_event(1, start_time="garbage", is_recurring=True, recurrence_days="1")])
        with pytest.raises(UnreadableEvent) as caught:
            backend_for(api).get_event("1")
        assert caught.value.repeats is True
        assert "cannot be read" in str(caught.value) and "delete_event" in str(caught.value)

    def test_get_event_by_id(self):
        api = FakeApi(events=[raw_event(i) for i in range(1, 600)])
        assert backend_for(api).get_event("555").id == "555"
        assert backend_for(api).get_event("9999") is None
        assert backend_for(api).get_event("abc") is None

    def test_calendars_without_their_nested_events(self):
        api = FakeApi(calendars=[{"id": 2, "name": "Work", "color": "#ff0000", "description": None,
                                  "events": [raw_event(1)]}])
        [calendar] = backend_for(api).list_calendars()
        assert calendar.model_dump() == {"id": "2", "name": "Work", "color": "#ff0000"}


class TestWriteEvents:
    def test_create_sends_naive_local_times_and_an_integer_calendar(self):
        api = FakeApi()
        draft = EventDraft(title="Lunch", start=datetime(2026, 12, 11, 13), end=datetime(2026, 12, 11, 14),
                           calendar_id="2", location="Cafe")
        created = backend_for(api).create_event(draft)
        assert api.bodies("POST", "/events/") == [{
            "title": "Lunch", "start_time": "2026-12-11T13:00:00", "end_time": "2026-12-11T14:00:00",
            "calendar_id": 2, "is_all_day": False, "description": None, "location": "Cafe"}]
        assert (created.id, created.title) == ("99", "Lunch")

    def test_replace_keeps_fields_the_tools_do_not_model(self):
        stored = raw_event(5, checklist='[{"text":"a","done":false}]', per_day_times=None, reminder_minutes=30)
        api = FakeApi(events=[stored])
        backend = backend_for(api)
        event = backend.get_event("5").model_copy(update={"title": "Renamed", "start": datetime(2026, 12, 12, 9),
                                                          "end": datetime(2026, 12, 12, 10)})
        updated = backend.replace_event(event).event
        [body] = api.bodies("PUT", "/events/5")
        assert "id" not in body
        assert body["checklist"] == '[{"text":"a","done":false}]'
        assert body["reminder_minutes"] == 30
        assert (body["title"], body["start_time"], body["end_time"]) == ("Renamed", "2026-12-12T09:00:00",
                                                                        "2026-12-12T10:00:00")
        assert updated.title == "Renamed"

    @pytest.mark.parametrize("source", [None, "none", "inferred"])
    def test_replace_holds_an_empty_reminder(self, source):
        """The PUT infers a reminder when minutes are null and the source is not "user". Before the fix a
        location change gave an event imported with no reminder a 30-minute one."""
        api = FakeApi(events=[raw_event(5, reminder_minutes=None, reminder_source=source)])
        backend = backend_for(api)
        backend.replace_event(backend.get_event("5").model_copy(update={"location": "Room 4"}))
        [body] = api.bodies("PUT", "/events/5")
        assert (body["reminder_minutes"], body["reminder_source"]) == (None, "user")

    def test_replace_returns_the_dependents_the_app_lists(self):
        api = FakeApi(events=[raw_event(5)])
        api.override[("PUT", "/events/5")] = httpx.Response(200, json={
            "event": raw_event(5, title="Moved"), "conflicts": [],
            "dependents": [{"id": 9, "title": "Notes", "start_time": "2026-12-11T14:00:00",
                            "end_time": "2026-12-11T15:00:00"}]})
        backend = backend_for(api)
        saved = backend.replace_event(backend.get_event("5").model_copy(update={"title": "Moved"}))
        assert saved.event.title == "Moved" and saved.dependents == ("9",)

    def test_replace_clears_a_missed_mark_as_the_editor_s_save_does(self):
        """Before the fix a moved event stayed on the app's missed list."""
        api = FakeApi(events=[raw_event(5, missed_at="2026-12-02T08:00:00")])
        backend = backend_for(api)
        backend.replace_event(backend.get_event("5").model_copy(update={"start": datetime(2026, 12, 14, 9),
                                                                         "end": datetime(2026, 12, 14, 10)}))
        [body] = api.bodies("PUT", "/events/5")
        assert body["missed_at"] is None

    def test_replace_keeps_a_set_reminder_and_its_source(self):
        api = FakeApi(events=[raw_event(5, reminder_minutes=15, reminder_source="inferred")])
        backend = backend_for(api)
        backend.replace_event(backend.get_event("5").model_copy(update={"location": "Room 4"}))
        [body] = api.bodies("PUT", "/events/5")
        assert (body["reminder_minutes"], body["reminder_source"]) == (15, "inferred")

    def test_replace_of_a_missing_event_is_not_found(self):
        api = FakeApi()
        event = Event(id="5", title="x", start=datetime(2026, 1, 1), end=datetime(2026, 1, 1, 1), calendar_id="1")
        with pytest.raises(NotFound):
            backend_for(api).replace_event(event)

    def test_delete_reports_whether_it_removed_something(self):
        api = FakeApi(events=[raw_event(5)])
        backend = backend_for(api)
        assert backend.delete_event("5") is True
        assert backend.delete_event("5") is False

    def test_skip_occurrence_posts_the_date_and_returns_the_event(self):
        api = FakeApi(events=[raw_event(7, is_recurring=True, recurrence_days="1")])
        event = backend_for(api).skip_occurrence("7", date(2026, 12, 14))
        assert api.bodies("POST", "/events/7/skip-date") == [{"date": "2026-12-14"}]
        assert event.repeats.skipped_dates == (date(2026, 12, 14),)

    def test_check_conflicts_payload_and_result(self):
        api = FakeApi()
        conflicts = backend_for(api).check_conflicts(datetime(2026, 12, 11, 13), datetime(2026, 12, 11, 14), "2",
                                                     exclude_event_id="5")
        assert api.bodies("POST", "/events/check-conflicts") == [{
            "start_time": "2026-12-11T13:00:00", "end_time": "2026-12-11T14:00:00", "calendar_id": 2,
            "exclude_event_id": 5}]
        assert [(c.event_id, c.kind) for c in conflicts] == [("4", "travel")]


class TestTasks:
    def test_list_maps_the_board_fields(self):
        api = FakeApi(tasks=[
            {"id": 1, "event_id": 0, "note": "Write report", "is_complete": False, "status": "doing",
             "priority": "high", "due_date": "2026-12-20", "estimated_minutes": 90},
            {"id": 2, "event_id": 7, "note": None, "is_complete": True, "status": "done", "priority": None,
             "due_date": "", "estimated_minutes": None},
        ])
        first, second = backend_for(api).list_tasks()
        assert (first.title, first.event_id, first.status, first.completed, first.priority, first.due_date) == (
            "Write report", None, "doing", False, "high", date(2026, 12, 20))
        assert (second.title, second.event_id, second.completed, second.priority, second.due_date) == (
            "", "7", True, "low", None)

    def test_create_without_an_event_sends_event_id_zero(self):
        api = FakeApi()
        task = backend_for(api).create_task(TaskDraft(title="Buy milk", priority="med"))
        [body] = api.bodies("POST", "/tasks/")
        assert (body["event_id"], body["note"], body["priority"]) == (0, "Buy milk", "med")
        assert task.event_id is None and task.title == "Buy milk"
        assert api.bodies("PUT", "/tasks/50") == []

    def test_create_sends_the_due_date_in_one_request(self):
        api = FakeApi()
        task = backend_for(api).create_task(TaskDraft(title="Essay", event_id="7", due_date=date(2026, 12, 20)))
        [body] = api.bodies("POST", "/tasks/")
        assert (body["event_id"], body["due_date"]) == (7, "2026-12-20")
        assert [r.method for r in api.requests] == ["POST"]
        assert task.due_date == date(2026, 12, 20) and task.event_id == "7"

    def test_two_tasks_without_an_event_are_two_tasks(self):
        api = FakeApi()
        backend = backend_for(api)
        first = backend.create_task(TaskDraft(title="Buy milk"))
        second = backend.create_task(TaskDraft(title="Buy milk"))
        assert first.id != second.id and len(api.tasks) == 2

    @pytest.mark.parametrize("completed, sent", [
        (True, {"is_complete": True, "status": "done"}), (False, {"is_complete": False, "status": "backlog"})])
    def test_set_completed(self, completed, sent):
        api = FakeApi(tasks=[{"id": 1, "event_id": 0, "note": "x", "is_complete": not completed,
                              "status": "backlog", "priority": "low", "due_date": None}])
        task = backend_for(api).set_task_completed("1", completed)
        assert api.bodies("PUT", "/tasks/1") == [sent]
        assert task.completed is completed

    def test_set_completed_on_a_missing_task_is_not_found(self):
        with pytest.raises(NotFound):
            backend_for(FakeApi()).set_task_completed("1", True)


class TestAnotherProgram:
    """Before the fix a 404 from another program on the port read "LoomAssist refused the change", even for a read."""

    @staticmethod
    def other(answer: httpx.Response) -> HttpBackend:
        return HttpBackend("http://127.0.0.1:8000", transport=httpx.MockTransport(lambda request: answer))

    @pytest.mark.parametrize("answer", [
        httpx.Response(404, text="<html><body>404 Not Found</body></html>"),
        httpx.Response(404, json={"detail": "Not Found"}),  # a web app without LoomAssist's routes
        httpx.Response(404, text=""),
    ])
    @pytest.mark.parametrize("call", [
        lambda b: b.list_events(), lambda b: b.list_calendars(), lambda b: b.list_tasks(),
        lambda b: b.get_event("3"),
        lambda b: b.create_event(EventDraft(title="x", start=datetime(2026, 12, 14, 9), end=datetime(2026, 12, 14, 10),
                                            calendar_id="1")),
    ])
    def test_a_404_without_loomassist_s_answer_names_the_wrong_program(self, answer, call):
        with pytest.raises(BackendUnavailable) as caught:
            call(self.other(answer))
        message = str(caught.value)
        assert "not LoomAssist" in message and "127.0.0.1:8000" in message and "refused" not in message

    def test_a_read_loomassist_turns_down_is_not_called_a_change(self):
        with pytest.raises(Rejected) as caught:
            self.other(httpx.Response(422, json={"detail": [{"loc": ["query", "limit"], "msg": "too big"}]})
                       ).list_calendars()
        assert "change" not in str(caught.value) and "limit: too big" in str(caught.value)

    def test_loomassist_s_own_not_found_is_still_not_found(self):
        api = FakeApi()
        with pytest.raises(NotFound):
            backend_for(api).set_task_completed("1", True)


class TestErrors:
    def test_connection_refused_means_the_app_is_closed(self):
        def refuse(request):
            raise httpx.ConnectError("[WinError 10061] refused", request=request)
        backend = HttpBackend("http://127.0.0.1:8000", transport=httpx.MockTransport(refuse))
        with pytest.raises(BackendUnavailable) as caught:
            backend.list_events()
        assert str(caught.value) == "LoomAssist is not running. Ask the user to open the app, then try again."

    def test_timeout(self):
        def slow(request):
            raise httpx.ReadTimeout("timed out", request=request)
        with pytest.raises(BackendUnavailable) as caught:
            HttpBackend("http://127.0.0.1:8000", transport=httpx.MockTransport(slow)).list_calendars()
        assert "did not answer" in str(caught.value)

    @pytest.mark.parametrize("failure", [httpx.ReadTimeout, httpx.ReadError, httpx.RemoteProtocolError])
    def test_a_write_cut_off_mid_request_may_still_be_applied(self, failure):
        def cut(request):
            raise failure("cut off", request=request)
        backend = HttpBackend("http://127.0.0.1:8000", transport=httpx.MockTransport(cut))
        with pytest.raises(BackendError) as caught:
            backend.create_event(EventDraft(title="x", start=datetime(2026, 1, 1), end=datetime(2026, 1, 1, 1),
                                            calendar_id="1"))
        message = str(caught.value)
        assert "may still be applied" in message and "try again" not in message.lower()

    @pytest.mark.parametrize("key, answer, write", [
        (("POST", "/events/"), httpx.Response(200, json={"event": {"id": 99, "start_time": "garbage"}}),
         lambda b: b.create_event(EventDraft(title="x", start=datetime(2026, 12, 14, 9), end=datetime(2026, 12, 14, 10),
                                             calendar_id="1"))),
        (("PUT", "/events/1"), httpx.Response(200, text="<html>saved</html>"),
         lambda b: b.replace_event(Event(id="1", title="x", start=datetime(2026, 12, 14, 9),
                                         end=datetime(2026, 12, 14, 10), calendar_id="1"))),
        (("GET", "/events/"), httpx.Response(500, text="boom"),
         lambda b: b.skip_occurrence("1", date(2026, 12, 14))),
        (("POST", "/tasks/"), httpx.Response(200, json={"oops": 1}),
         lambda b: b.create_task(TaskDraft(title="x"))),
        (("PUT", "/tasks/1"), httpx.Response(200, json=[]),
         lambda b: b.set_task_completed("1", True)),
    ])
    def test_a_change_whose_answer_cannot_be_read_says_it_was_made(self, key, answer, write):
        """Before the fix each of these raised an error, or crashed, after LoomAssist had made the change."""
        api = FakeApi(events=[raw_event(1, is_recurring=True, recurrence_days="1")],
                      tasks=[{"id": 1, "event_id": 0, "note": "x", "is_complete": False, "status": "backlog",
                              "priority": "low"}])
        backend = backend_for(api)
        if key == ("PUT", "/events/1"):
            backend.get_event("1")  # replace_event reads the row first; only the PUT's answer is broken
        api.override[key] = answer
        with pytest.raises(Applied) as caught:
            write(backend)
        assert "do not make it again" in str(caught.value)

    def test_a_server_error_during_a_change_may_still_be_applied(self):
        api = FakeApi()
        api.override[("POST", "/events/")] = httpx.Response(500, text="Traceback")
        draft = EventDraft(title="x", start=datetime(2026, 12, 14, 9), end=datetime(2026, 12, 14, 10), calendar_id="1")
        with pytest.raises(Unconfirmed) as caught:
            backend_for(api).create_event(draft)
        assert "may still be applied" in str(caught.value) and "Traceback" not in str(caught.value)

    def test_a_write_outlasts_the_read_timeout(self):
        stub = StubApi().start()
        try:
            backend = HttpBackend(stub.url, timeout=0.3)
            stub.slow = {("POST", "/events/"): 1.0, ("GET", "/calendars/"): 1.0}
            created = backend.create_event(EventDraft(title="Slow", start=datetime(2026, 12, 14, 9),
                                                      end=datetime(2026, 12, 14, 10), calendar_id="1"))
            assert any(e["id"] == int(created.id) for e in stub.snapshot()["events"])
            with pytest.raises(BackendUnavailable, match="did not answer"):
                backend.list_calendars()
        finally:
            stub.stop()

    def test_a_rejection_carries_the_app_message(self):
        api = FakeApi()
        api.override[("POST", "/events/")] = httpx.Response(422, json={"detail": {"error": {
            "code": "out_of_range", "detail": "Event year must be between 1970 and 2100."}}})
        draft = EventDraft(title="x", start=datetime(2026, 1, 1), end=datetime(2026, 1, 1, 1), calendar_id="1")
        with pytest.raises(Rejected) as caught:
            backend_for(api).create_event(draft)
        assert "Event year must be between 1970 and 2100." in str(caught.value)

    def test_a_validation_list_is_summarized(self):
        api = FakeApi()
        api.override[("POST", "/events/")] = httpx.Response(422, json={"detail": [
            {"loc": ["body", "title"], "msg": "Field required", "type": "missing"}]})
        draft = EventDraft(title="x", start=datetime(2026, 1, 1), end=datetime(2026, 1, 1, 1), calendar_id="1")
        with pytest.raises(Rejected) as caught:
            backend_for(api).create_event(draft)
        assert "title: Field required" in str(caught.value)

    def test_a_server_error_hides_its_body(self):
        api = FakeApi()
        api.override[("GET", "/tasks/")] = httpx.Response(500, text="Traceback (most recent call last): File C:\\x.py")
        with pytest.raises(BackendFailed) as caught:
            backend_for(api).list_tasks()
        assert "Traceback" not in str(caught.value) and "HTTP 500" in str(caught.value)


class TestIds:
    @pytest.mark.parametrize("bad", ["²", "٣", "9" * 30, str(2**63), "-1", "1.0", " 1"])
    def test_an_id_the_api_cannot_take_sends_nothing_and_is_not_found(self, bad):
        """A superscript digit passed str.isdigit and int() then raised; a 30-digit id made the app answer 500."""
        api = FakeApi(events=[raw_event(1)], tasks=[{"id": 1, "event_id": 0, "note": "x", "is_complete": False,
                                                     "status": "backlog", "priority": "low"}])
        backend = backend_for(api)
        assert backend.get_event(bad) is None
        assert backend.delete_event(bad) is False
        with pytest.raises(NotFound):
            backend.set_task_completed(bad, True)
        assert [r.method for r in api.requests if r.method != "GET"] == []

    def test_the_largest_id_the_store_holds_still_works(self):
        api = FakeApi(events=[raw_event(2**63 - 1)])
        assert backend_for(api).get_event(str(2**63 - 1)) is not None


class TestLoopbackOnly:
    @pytest.mark.parametrize("url", ["http://127.0.0.1:8000", "http://localhost:8000", "http://[::1]:8000",
                                     "http://127.0.0.2:9000/", "https://localhost"])
    def test_loopback_urls_are_accepted(self, url):
        assert loopback_url(url) == url.rstrip("/")

    @pytest.mark.parametrize("url", ["http://192.168.1.5:8000", "http://example.com", "http://127.0.0.1.nip.io",
                                     "https://localhost.evil.com", "ftp://127.0.0.1", "", "127.0.0.1:8000",
                                     "http://0.0.0.0:8000"])
    def test_anything_else_is_refused(self, url):
        with pytest.raises(ValueError) as caught:
            loopback_url(url)
        assert "loopback" in str(caught.value)

    def test_the_backend_refuses_a_remote_url(self):
        with pytest.raises(ValueError):
            HttpBackend("http://10.0.0.8:8000")
