"""
Find-free, autopilot and inbox propose with offset-aware times.

Stored events are naive local, but drag, resize and quick create used to send
JavaScript's toISOString() ("...T16:00:00.000Z"), and those rows are still in
users' databases. Every time here is written as a local wall-clock time and
converted the way the UI converts it, so the tests pass in any time zone.

Run in isolation:
    cd backend-api && pytest tests/test_offset_aware_scheduling.py -v
"""
import sys
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock
from sqlmodel import create_engine, Session, SQLModel
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

import database.database as _db
_TEST_ENGINE = create_engine(
    "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
)
_db.engine = _TEST_ENGINE
_db.SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_TEST_ENGINE)

sys.modules.setdefault("faster_whisper", MagicMock())
sys.modules["faster_whisper"].WhisperModel = MagicMock(return_value=MagicMock())
sys.modules.setdefault("ollama", MagicMock())
sys.modules.setdefault("pypdf", MagicMock())
sys.modules["pypdf"].PdfReader = MagicMock()
sys.modules.setdefault("sentence_transformers", MagicMock())
sys.modules.setdefault("zeroconf", MagicMock())
sys.modules.setdefault("caldav", MagicMock())

from main import app, get_db  # noqa: E402
from database import models  # noqa: E402
from fastapi.testclient import TestClient
import pytest

app.dependency_overrides[get_db] = lambda: (yield Session(_TEST_ENGINE))
client = TestClient(app)

DAY = "2030-05-15"  # a Wednesday, away from any DST change


@pytest.fixture(autouse=True)
def reset_db():
    SQLModel.metadata.create_all(_TEST_ENGINE)
    yield
    SQLModel.metadata.drop_all(_TEST_ENGINE)


def as_utc_z(local: str) -> str:
    """What `new Date(local).toISOString()` sends for a local wall time."""
    return datetime.fromisoformat(local).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def as_offset(local: str, hours: float) -> str:
    """The same instant written with a fixed UTC offset, e.g. +05:30."""
    tz = timezone(timedelta(hours=hours))
    return datetime.fromisoformat(local).astimezone(tz).isoformat()


def store_event(start: str, end: str) -> None:
    """Insert a row exactly as given, the way a PUT with Z strings stored it."""
    with Session(_TEST_ENGINE) as s:
        cal = s.query(models.Calendar).first()
        if cal is None:
            cal = models.Calendar(name="Work")
            s.add(cal)
            s.commit()
            s.refresh(cal)
        s.add(models.Event(title="Busy", start_time=start, end_time=end, calendar_id=cal.id))
        s.commit()


def find_free(window_start: str, window_end: str) -> list[tuple[str, str]]:
    r = client.post("/schedule/find-free", json={
        "window_start": window_start, "window_end": window_end,
        "duration_minutes": 60, "working_hours_start": 9, "working_hours_end": 18,
    })
    assert r.status_code == 200, r.text
    return [(s["start"], s["end"]) for s in r.json()["slots"]]


def hours(*pairs: tuple[int, int]) -> list[tuple[str, str]]:
    return [(f"{DAY}T{a:02d}:00:00", f"{DAY}T{b:02d}:00:00") for a, b in pairs]


# ── find-free ────────────────────────────────────────────────────────────────

def test_find_free_reads_a_z_window_as_local_time():
    slots = find_free(as_utc_z(f"{DAY}T00:00:00"), as_utc_z(f"{DAY}T23:59:00"))
    assert slots == hours((9, 10), (10, 11), (11, 12), (12, 13), (13, 14))


def test_find_free_with_a_naive_window_skips_a_stored_z_event():
    store_event(as_utc_z(f"{DAY}T09:00:00"), as_utc_z(f"{DAY}T10:00:00"))
    slots = find_free(f"{DAY}T00:00:00", f"{DAY}T23:59:00")
    assert slots == hours((10, 11), (11, 12), (12, 13), (13, 14), (14, 15))


def test_find_free_with_mixed_stored_times_and_a_z_window():
    store_event(f"{DAY}T09:00:00", f"{DAY}T10:00:00")
    store_event(as_utc_z(f"{DAY}T11:00:00"), as_utc_z(f"{DAY}T12:00:00"))
    store_event(as_offset(f"{DAY}T13:00:00", 5.5), as_offset(f"{DAY}T14:00:00", 5.5))
    slots = find_free(as_utc_z(f"{DAY}T00:00:00"), as_utc_z(f"{DAY}T23:59:00"))
    assert slots == hours((10, 11), (12, 13), (14, 15), (15, 16), (16, 17))


# ── autopilot ────────────────────────────────────────────────────────────────

def autopilot(window_start: str, window_end: str) -> dict:
    r = client.post("/schedule/autopilot", json={
        "window_start": window_start, "window_end": window_end,
        "working_hours_start": 9, "working_hours_end": 18,
    })
    assert r.status_code == 200, r.text
    return r.json()


def add_task(note: str, minutes: int) -> None:
    r = client.post("/tasks/", json={"event_id": 0, "note": note, "estimated_minutes": minutes})
    assert r.status_code == 200


def test_autopilot_reads_a_z_window_as_local_time():
    add_task("Write report", 60)
    data = autopilot(as_utc_z(f"{DAY}T00:00:00"), as_utc_z(f"{DAY}T23:59:00"))
    assert [(p["start"], p["end"]) for p in data["proposals"]] == hours((9, 10))


def test_autopilot_places_tasks_around_mixed_stored_times():
    store_event(as_utc_z(f"{DAY}T09:00:00"), as_utc_z(f"{DAY}T11:00:00"))
    store_event(f"{DAY}T11:00:00", f"{DAY}T12:00:00")
    add_task("Write report", 60)
    add_task("Review notes", 60)
    data = autopilot(f"{DAY}T00:00:00", f"{DAY}T23:59:00")
    assert sorted((p["start"], p["end"]) for p in data["proposals"]) == hours((12, 13), (13, 14))
    assert data["overflow"] == []


# ── inbox propose ────────────────────────────────────────────────────────────

def test_inbox_propose_treats_a_stored_z_event_as_busy():
    """Propose searches the next 7 days. One Z event covering all of them
    leaves no free slot, so nothing can be proposed."""
    now = datetime.now().replace(microsecond=0)
    store_event(as_utc_z((now - timedelta(hours=1)).isoformat()),
                as_utc_z((now + timedelta(days=8)).isoformat()))
    item = client.post("/inbox", json={"text": "renew passport"}).json()
    r = client.post(f"/inbox/{item['id']}/propose")
    assert r.status_code == 200, r.text
    assert r.json()["proposed_start"] is None
