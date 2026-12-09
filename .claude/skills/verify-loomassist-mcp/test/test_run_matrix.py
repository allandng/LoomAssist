"""Prove run_matrix.py against the real MCP server process and mcp-server/tests/stub_api.py.

    $env:LOOM_MCP_DIR = "C:/path/to/LoomAssist/mcp-server"     # default: <repo>/mcp-server
    python .claude/skills/verify-loomassist-mcp/test/test_run_matrix.py

Needs uv on PATH. The stub listens on a free loopback port, so nothing here touches port 8000 or a database.
"""

from __future__ import annotations

import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
RUNNER = SKILL / "scripts" / "run_matrix.py"
MCP_DIR = Path(os.environ.get("LOOM_MCP_DIR", SKILL.parent.parent.parent / "mcp-server"))
SERVER = f"uv run --quiet --directory {shlex.quote(MCP_DIR.resolve().as_posix())} python -m loom_mcp"


def run(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run([sys.executable, str(RUNNER), *args], capture_output=True, text=True, encoding="utf-8",
                          timeout=600)


class Lint(unittest.TestCase):
    def test_matrix_and_feature_map_agree(self):
        r = run("--lint")
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertRegex(r.stdout, r"LINT: PASS  \d+ rows across 12 tools")


class Refusal(unittest.TestCase):
    def test_refuses_an_api_that_is_not_a_verify_run(self):
        r = run("--api", "http://127.0.0.1:9", "--matrix", str(SKILL / "test" / "stub-matrix.json"))
        self.assertEqual(r.returncode, 2, r.stdout)
        self.assertIn("ERROR:", r.stdout)


@unittest.skipUnless((MCP_DIR / "loom_mcp").is_dir(), f"no mcp-server at {MCP_DIR}; set LOOM_MCP_DIR")
class AgainstStub(unittest.TestCase):
    def setUp(self):
        # Reports go to a folder of this test's own, not the %TEMP%\loom-verify home a live stack uses.
        self.out = tempfile.mkdtemp(prefix="verify-mcp-test-")
        self.addCleanup(shutil.rmtree, self.out, ignore_errors=True)
        self.stub = subprocess.Popen([sys.executable, str(MCP_DIR / "tests" / "stub_api.py")], stdin=subprocess.PIPE,
                                     stdout=subprocess.PIPE, text=True)
        self.url = self.stub.stdout.readline().strip()
        self.assertRegex(self.url, r"^http://127\.0\.0\.1:\d+")

    def tearDown(self):
        self.stub.stdin.close()
        self.stub.wait(timeout=10)
        self.stub.stdout.close()

    def matrix(self, *extra: str) -> subprocess.CompletedProcess:
        return run("--test-backend", "--api", self.url, "--server", SERVER, "--seed-today", "2026-12-09",
                   "--matrix", str(SKILL / "test" / "stub-matrix.json"), "--out", str(Path(self.out) / "report.json"), *extra)

    def check_output(self, r: subprocess.CompletedProcess, era: str):
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        for row in ("list_calendars.all", "list_events.week", "create_event.created", "cancel_occurrence.cancelled",
                    "complete_task.done", "get_event.unknown"):
            self.assertRegex(r.stdout, rf"(?m)^PASS  {re.escape(row)}$", r.stdout)
        self.assertRegex(r.stdout, r"(?m)^FAIL  list_calendars\.must-fail\n {8}call 1 list_calendars: calendars has 2, want exactly 3\n"
                                   r" {8}call 1 list_calendars: calendars\.0\.name is \"Personal\", want \"Nobody\"$")
        self.assertRegex(r.stdout, r"(?m)^ERROR get_event\.plan-error\n {8}call 1 get_event: unknown variable \{\{NOT_SAVED\}\}")
        self.assertRegex(r.stdout, rf"MATRIX: FAIL  rows 6/8 passed \(1 failed, 1 errors\)  checks \d+/\d+ passed  era {era}")

    def test_modern(self):
        self.check_output(self.matrix("--era", "modern"), "modern")

    def test_legacy(self):
        self.check_output(self.matrix("--era", "legacy"), "legacy")

    def test_only_still_runs_setup(self):
        r = self.matrix("--only", "cancel_occurrence")
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertRegex(r.stdout, r"MATRIX: PASS  rows 1/1 passed")


if __name__ == "__main__":
    unittest.main(verbosity=2)
