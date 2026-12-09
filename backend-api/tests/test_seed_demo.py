"""
seed_demo.py lays its demo week out on the week that holds today, or the
day given in LOOM_SEED_TODAY. Each case seeds a throwaway database in a
subprocess and reads the rows back.

Run in isolation:
    cd backend-api && pytest tests/test_seed_demo.py -v
"""
import os
import sqlite3
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parent.parent


def seed(tmp_path: Path, today: str | None) -> subprocess.CompletedProcess:
    env = {k: v for k, v in os.environ.items() if k != "LOOM_SEED_TODAY"}
    env.update(
        LOOM_DB_PATH=str(tmp_path / "loom.sqlite3"),
        LOOM_DATA_DIR=str(tmp_path),
        LOOM_LOG_DIR=str(tmp_path / "logs"),
        LOOM_SECRETS_DIR=str(tmp_path / "secrets"),
        PYTHONIOENCODING="utf-8",
    )
    if today is not None:
        env["LOOM_SEED_TODAY"] = today
    return subprocess.run(
        [sys.executable, "seed_demo.py"], cwd=BACKEND, env=env,
        capture_output=True, text=True, encoding="utf-8", timeout=120,
    )


def event_days(tmp_path: Path) -> dict[str, date]:
    with sqlite3.connect(tmp_path / "loom.sqlite3") as conn:
        rows = conn.execute("SELECT title, start_time FROM event").fetchall()
    return {title: date.fromisoformat(start[:10]) for title, start in rows}


def assert_week_starts(days: dict[str, date], monday: date) -> None:
    week = {
        "Team Standup": 0, "Sprint Planning": 0, "1:1 with Maya": 1,
        "System Design Review": 2, "Code Review Session": 3, "Sprint Demo": 4,
        "Retrospective": 4, "Morning Yoga": 5, "Deep Work Block": 5,
        "Sprint 9 Kickoff": 7, "Product Roadmap Review": 10,
    }
    assert {t: days[t] for t in week} == {t: monday + timedelta(days=n) for t, n in week.items()}


@pytest.mark.parametrize("today, monday", [
    ("2026-04-25", "2026-04-20"),  # Saturday: the layout the fixed date produced
    ("2026-12-09", "2026-12-07"),  # Wednesday
    ("2027-01-10", "2027-01-04"),  # Sunday ends a Monday-based week
    ("2027-03-01", "2027-03-01"),  # Monday
])
def test_events_land_in_the_week_of_the_seed_day(tmp_path, today, monday):
    r = seed(tmp_path, today)
    assert r.returncode == 0, r.stdout + r.stderr
    assert_week_starts(event_days(tmp_path), date.fromisoformat(monday))


def test_seed_defaults_to_the_current_week(tmp_path):
    before = date.today()
    r = seed(tmp_path, None)
    after = date.today()
    assert r.returncode == 0, r.stdout + r.stderr
    mondays = {d - timedelta(days=d.weekday()) for d in (before, after)}
    assert event_days(tmp_path)["Sprint Planning"] in mondays


def test_standup_keeps_repeating_after_the_seeded_week(tmp_path):
    r = seed(tmp_path, "2027-06-16")
    assert r.returncode == 0, r.stdout + r.stderr
    with sqlite3.connect(tmp_path / "loom.sqlite3") as conn:
        (end,) = conn.execute(
            "SELECT recurrence_end FROM event WHERE title = 'Team Standup'").fetchone()
    assert date.fromisoformat(end) > date(2027, 6, 16) + timedelta(weeks=4)


def test_a_malformed_seed_day_stops_before_writing(tmp_path):
    r = seed(tmp_path, "next tuesday")
    assert r.returncode != 0
    assert "LOOM_SEED_TODAY" in r.stderr
    assert not (tmp_path / "loom.sqlite3").exists()
