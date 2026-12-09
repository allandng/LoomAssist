"""
The conflict check skips soft-deleted events.

A voice cancel (and cloud sync) tombstones an event by setting `deleted_at`
instead of deleting the row. Every list hides it, but get_conflicts still
counted it, so a slot that looked free was refused with an id nobody could find.

Setup follows tests/test_duration.py: patch the DB engine and stub heavy
imports before importing main.
"""
import sys
from unittest.mock import MagicMock

from sqlmodel import create_engine, SQLModel, Session
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

import database.database as _db

_TEST_ENGINE = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
_db.engine = _TEST_ENGINE
_db.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_TEST_ENGINE)

for _mod in ("faster_whisper", "ollama", "pypdf", "pypdf.PdfReader", "sentence_transformers", "zeroconf", "caldav"):
    sys.modules.setdefault(_mod, MagicMock())
sys.modules["faster_whisper"].WhisperModel = MagicMock(return_value=MagicMock())
sys.modules["pypdf"].PdfReader = MagicMock()

import pytest
from fastapi.testclient import TestClient

from database import models
from main import app, get_db


def _override_get_db():
    with Session(_TEST_ENGINE) as session:
        yield session


app.dependency_overrides[get_db] = _override_get_db
client = TestClient(app, raise_server_exceptions=True)


@pytest.fixture(autouse=True)
def fresh_db():
    SQLModel.metadata.create_all(_TEST_ENGINE)
    yield
    SQLModel.metadata.drop_all(_TEST_ENGINE)


def _calendar() -> int:
    with Session(_TEST_ENGINE) as session:
        calendar = models.Calendar(name="Work")
        session.add(calendar)
        session.commit()
        return calendar.id


def _event(calendar_id: int, title: str, deleted_at: str | None = None) -> int:
    with Session(_TEST_ENGINE) as session:
        event = models.Event(title=title, start_time="2026-12-14T09:00:00", end_time="2026-12-14T10:00:00",
                             calendar_id=calendar_id, reminder_minutes=0, reminder_source="user",
                             travel_time_minutes=30, deleted_at=deleted_at)
        session.add(event)
        session.commit()
        return event.id


def _check(calendar_id: int, start: str, end: str) -> list[int]:
    response = client.post("/events/check-conflicts", json={"start_time": start, "end_time": end,
                                                            "calendar_id": calendar_id})
    assert response.status_code == 200
    return [row["id"] for row in response.json()["conflicts"]]


def test_a_tombstoned_event_is_not_a_conflict():
    calendar_id = _calendar()
    _event(calendar_id, "Cancelled by voice", deleted_at="2026-12-09T08:00:00")
    assert _check(calendar_id, "2026-12-14T09:30:00", "2026-12-14T10:30:00") == []


def test_a_tombstoned_event_s_travel_time_is_not_a_conflict():
    calendar_id = _calendar()
    _event(calendar_id, "Cancelled by voice", deleted_at="2026-12-09T08:00:00")
    assert _check(calendar_id, "2026-12-14T08:30:00", "2026-12-14T09:00:00") == []


def test_a_live_event_still_is():
    calendar_id = _calendar()
    live = _event(calendar_id, "Standup")
    _event(calendar_id, "Cancelled by voice", deleted_at="2026-12-09T08:00:00")
    assert _check(calendar_id, "2026-12-14T09:30:00", "2026-12-14T10:30:00") == [live]


def test_create_does_not_report_a_tombstoned_event_as_a_conflict():
    calendar_id = _calendar()
    _event(calendar_id, "Cancelled by voice", deleted_at="2026-12-09T08:00:00")
    response = client.post("/events/", json={"title": "New", "start_time": "2026-12-14T09:30:00",
                                             "end_time": "2026-12-14T10:30:00", "calendar_id": calendar_id,
                                             "reminder_minutes": 0})
    assert response.status_code == 200
    assert response.json()["conflicts"] == []
