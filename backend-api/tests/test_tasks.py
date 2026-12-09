"""
Task board — PUT /tasks/{id} partial-update semantics.
Run in isolation:
    cd backend-api && pytest tests/test_tasks.py -v
"""
import sys
from unittest.mock import MagicMock
from sqlmodel import create_engine, Session, SQLModel
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker

# ── Patch DB before importing main ────────────────────────────────────────────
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
from fastapi.testclient import TestClient
import pytest

app.dependency_overrides[get_db] = lambda: (yield Session(_TEST_ENGINE))
client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_db():
    SQLModel.metadata.create_all(_TEST_ENGINE)
    yield
    SQLModel.metadata.drop_all(_TEST_ENGINE)


def _make_task(**extra):
    r = client.post("/tasks/", json={"event_id": 1, "note": "Write lab report", "priority": "high", **extra})
    assert r.status_code == 200
    return r.json()


def test_completing_a_task_keeps_its_note():
    """The board's done toggle sends only {is_complete, status}."""
    task = _make_task()
    r = client.put(f"/tasks/{task['id']}", json={"is_complete": True, "status": "done"})
    assert r.status_code == 200
    body = r.json()
    assert body["is_complete"] is True
    assert body["status"] == "done"
    assert body["note"] == "Write lab report"
    assert body["priority"] == "high"


@pytest.mark.parametrize("patch_body", [
    {"priority": "low"},
    {"note": "Renamed"},
    {"due_date": "2026-06-01"},
    {"estimated_minutes": 45},
])
def test_single_field_edits_are_accepted(patch_body):
    """Each inline edit on the board sends just the field it changed."""
    task = _make_task()
    r = client.put(f"/tasks/{task['id']}", json=patch_body)
    assert r.status_code == 200
    body = r.json()
    (field, value), = patch_body.items()
    assert body[field] == value
    assert body["is_complete"] is False


def test_optional_fields_can_be_cleared():
    task = _make_task(estimated_minutes=30)
    client.put(f"/tasks/{task['id']}", json={"due_date": "2026-06-01"})
    r = client.put(f"/tasks/{task['id']}", json={"estimated_minutes": None, "due_date": ""})
    assert r.status_code == 200
    body = r.json()
    assert body["estimated_minutes"] is None
    assert body["due_date"] is None


def test_null_does_not_blank_required_columns():
    task = _make_task()
    r = client.put(f"/tasks/{task['id']}", json={"status": None, "priority": None, "is_complete": None})
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "backlog"
    assert body["priority"] == "high"
    assert body["is_complete"] is False


def test_unknown_task_is_404():
    assert client.put("/tasks/9999", json={"priority": "low"}).status_code == 404


def test_each_standalone_task_is_created():
    """The board and Focus add standalone tasks with event_id 0."""
    first = client.post("/tasks/", json={"event_id": 0, "note": "Buy stamps"})
    second = client.post("/tasks/", json={"event_id": 0, "note": "Call the bank"})
    assert first.status_code == second.status_code == 200
    assert first.json()["id"] != second.json()["id"]
    notes = sorted(t["note"] for t in client.get("/tasks/").json())
    assert notes == ["Buy stamps", "Call the bank"]


def test_task_with_no_event_id_is_created():
    r = client.post("/tasks/", json={"note": "Water the plants"})
    assert r.status_code == 200
    assert r.json()["event_id"] == 0
    assert r.json()["note"] == "Water the plants"


def test_pinning_an_event_twice_returns_the_first_task():
    """The event editor's "add to task board" relies on this."""
    first = client.post("/tasks/", json={"event_id": 7, "note": ""}).json()
    again = client.post("/tasks/", json={"event_id": 7, "note": "second click"}).json()
    assert again["id"] == first["id"]
    assert len(client.get("/tasks/").json()) == 1


@pytest.mark.parametrize("sent, stored", [("2026-06-01", "2026-06-01"), ("", None)])
def test_new_task_keeps_its_due_date(sent, stored):
    """Adding to the board's Today group sends the group's due date."""
    r = client.post("/tasks/", json={"event_id": 0, "note": "Pay rent", "due_date": sent})
    assert r.status_code == 200
    assert r.json()["due_date"] == stored
