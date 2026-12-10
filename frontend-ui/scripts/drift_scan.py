#!/usr/bin/env python3
"""Run the design-record drift scanner over the app and fail on drift.

    python frontend-ui/scripts/drift_scan.py            # exit 1 on drift, see below
    python frontend-ui/scripts/drift_scan.py --verbose  # also print each allowed finding and its rule
    python frontend-ui/scripts/drift_scan.py --write    # save the raw scan over docs/design/drift-scan.txt

It exits 1 when the scan has a finding no rule allows, when a rule allows
nothing (delete the rule), or when drift-scan.txt differs from a fresh scan
(rerun with --write). Exit 2 when the scanner itself fails.

design_drift.py beside this file is the design-record skill's scanner, copied
unchanged from askillissue plugins/plan-to-pr/skills/design-record/scripts/
at a82fd19. It has no config file, so the allow rules live in ALLOW below.
Each rule names the path, the finding kind, the source line it may cover and
why the finding is not drift. Adding a rule needs a person's yes.
Standard library only. Python 3.11+.
"""

from __future__ import annotations

import argparse
import fnmatch
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SCANNER = HERE / "design_drift.py"
SAVED = REPO / "frontend-ui/docs/design/drift-scan.txt"
ARGS = [
    "frontend-ui/src/src",
    "--repo", str(REPO),
    "--tokens", "frontend-ui/docs/design/tokens.json",
    "--theme-file", "frontend-ui/src/src/styles/tokens.css",
]
FINDING = re.compile(r"(?P<path>.+?):(?P<line>\d+): (?P<kind>[\w-]+): (?P<value>.*?)  ->  ")


@dataclass(frozen=True)
class Allow:
    path: str
    kind: str
    line: str
    reason: str

    def covers(self, path: str, kind: str, source: str) -> bool:
        return fnmatch.fnmatch(path, self.path) and kind == self.kind and re.search(self.line, source) is not None


ALLOW = [
    Allow(
        "frontend-ui/src/src/*/__tests__/*", "raw-color", r"#[0-9A-Fa-f]{6}",
        "Test data, not chrome. The scanner skips *.test.* and *.spec.* but not the helpers in __tests__/.",
    ),
    Allow(
        "frontend-ui/src/src/lib/colors.ts", "raw-color",
        r"^\s*(export const DEFAULT_TIMELINE_COLOR = '#[0-9A-Fa-f]{6}';|'#[0-9A-Fa-f]{6}', // )",
        "The timeline palette and its default. A timeline's color is user data stored as hex per row "
        "and parsed by inkOn(), so it cannot be a CSS token. This file is its one source.",
    ),
    Allow(
        "frontend-ui/src/src/types.ts", "raw-color", r"^\s*color: string; // .*'#6366f1'",
        "Inside the trailing // comment that documents the backend default of Calendar.color.",
    ),
    Allow(
        "frontend-ui/src/src/styles/global.css", "raw-color", r"^\s*border: 1px solid #888 !important;",
        "The print stylesheet's event border. Print ink is the same in every theme and every color "
        "token changes with the theme, so no token holds it.",
    ),
]


def raw_scan() -> str:
    done = subprocess.run(
        [sys.executable, "-I", "-X", "utf8", str(SCANNER), *ARGS],
        cwd=REPO, capture_output=True, text=True, encoding="utf-8",
    )
    if done.returncode != 0:
        sys.exit(f"design_drift.py failed ({done.returncode}): {done.stderr.strip()}")
    return done.stdout


def source_line(path: str, number: int, cache: dict[str, list[str]]) -> str:
    if path not in cache:
        cache[path] = (REPO / path).read_text(encoding="utf-8").splitlines()
    lines = cache[path]
    return lines[number - 1] if 0 < number <= len(lines) else ""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--write", action="store_true", help="save the raw scan over drift-scan.txt")
    parser.add_argument("--verbose", action="store_true", help="print each allowed finding and its rule")
    args = parser.parse_args()

    scan = raw_scan()
    if args.write:
        SAVED.write_text(scan, encoding="utf-8", newline="\n")
        print(f"wrote {SAVED.relative_to(REPO).as_posix()}")

    cache: dict[str, list[str]] = {}
    used = {rule: 0 for rule in ALLOW}
    findings, left = 0, []
    for text in scan.splitlines():
        if not (m := FINDING.match(text)):
            continue
        findings += 1
        source = source_line(m["path"], int(m["line"]), cache)
        rule = next((r for r in ALLOW if r.covers(m["path"], m["kind"], source)), None)
        if rule is None:
            left.append(text)
            continue
        used[rule] += 1
        if args.verbose:
            print(f"allowed  {text.split('  ->  ')[0]}\n         {rule.reason}")

    for text in left:
        print(text)
    idle = [rule for rule, n in used.items() if n == 0]
    for rule in idle:
        print(f"rule allows nothing, delete it: {rule.path} {rule.kind} /{rule.line}/")
    saved = SAVED.read_text(encoding="utf-8") if SAVED.is_file() else ""
    stale = saved.replace("\r\n", "\n") != scan.replace("\r\n", "\n")
    if stale:
        print("drift-scan.txt differs from a fresh scan: rerun with --write")

    allowed = findings - len(left)
    print(f"design drift: {findings} findings, {allowed} allowed by {len(ALLOW) - len(idle)} rules, {len(left)} left")
    return 1 if left or idle or stale else 0


if __name__ == "__main__":
    sys.exit(main())
