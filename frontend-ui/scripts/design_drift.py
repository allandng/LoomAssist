#!/usr/bin/env python3
"""Find design drift: values and components that bypass the design record.

    python3 design_drift.py --base main                 # only lines this change added
    python3 design_drift.py src app components          # whole folders, for a baseline
    python3 design_drift.py --base main --tokens docs/design/tokens.json \
        --theme-file app/globals.css --inventory docs/design/components.md

Flags, in source files outside the token and theme files:
  raw-color      a hex, rgb(), hsl() or oklch() literal
  arbitrary      a Tailwind arbitrary value such as p-[13px] or bg-[#fff]
  inline-style   a style attribute carrying a color or a pixel value
  palette        a raw palette class such as bg-pink-500 (only with --semantic-only)
  duplicate      a new component file that looks like a copy of one in the inventory

For a raw color it names the matching token, or the nearest one.

With --base it exits 1 when it finds anything. Without, it prints counts and
exits 0, unless --strict. It is a scan, not a parser: read what it flags.

Standard library only. Python 3.11+.
"""

from __future__ import annotations

import argparse
import fnmatch
import json
import re
import subprocess
import sys
from pathlib import Path

SOURCE_EXT = {".tsx", ".jsx", ".ts", ".js", ".vue", ".svelte", ".astro", ".html", ".css", ".scss", ".sass", ".less", ".mdx"}
DEFAULT_ALLOW = [
    "*tailwind.config.*", "*/tokens.*", "tokens.*", "*/theme.*", "theme.*", "docs/design/*",
    "*.svg", "*.test.*", "*.spec.*", "*/node_modules/*", "*/dist/*", "*/.next/*", "*/build/*",
]
HEX = re.compile(r"(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b")
COLOR_FN = re.compile(r"\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(\s*[\d.]")
ARBITRARY = re.compile(r"(?<![\w-])((?:[a-z][\w]*:)*-?[a-z][a-z0-9]*(?:-[a-z0-9]+)*-\[[^\]\s]+\])")
INLINE_STYLE = re.compile(r"style\s*=\s*(?:\{\{[^}]*\}\}|\"[^\"]*\"|'[^']*')")
STYLE_VALUE = re.compile(r"#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?px\b|\brgba?\(|\bhsla?\(")
PALETTE = re.compile(
    r"\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|decoration|shadow|divide|accent|caret|placeholder)-"
    r"(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|"
    r"violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)\b"
)
CSS_VAR_DEF = re.compile(r"(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\b")
COMPONENT_DIR = re.compile(r"(^|/)(components|ui|widgets)/", re.I)


def to_rgb(value: str) -> tuple[int, int, int] | None:
    value = value.lstrip("#")
    if len(value) in (3, 4):
        value = "".join(ch * 2 for ch in value[:3])
    if len(value) in (6, 8):
        try:
            return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)
        except ValueError:
            return None
    return None


def load_tokens(tokens: Path | None, theme_files: list[Path]) -> dict[str, tuple[int, int, int]]:
    found: dict[str, tuple[int, int, int]] = {}

    def walk(node: object, trail: list[str]) -> None:
        if not isinstance(node, dict):
            return
        if "$value" in node:
            value = node["$value"]
            if isinstance(value, dict):
                value = value.get("hex")
            if isinstance(value, str) and value.startswith("#") and (rgb := to_rgb(value)):
                found[".".join(trail)] = rgb
            return
        for key, child in node.items():
            if not key.startswith("$"):
                walk(child, trail + [key])

    if tokens and tokens.is_file():
        try:
            walk(json.loads(tokens.read_text(encoding="utf-8")), [])
        except json.JSONDecodeError:
            print(f"could not parse {tokens}", file=sys.stderr)
    for path in theme_files:
        if path.is_file():
            for name, value in CSS_VAR_DEF.findall(path.read_text(encoding="utf-8", errors="replace")):
                if rgb := to_rgb(value):
                    found[name] = rgb
    return found


def suggest(hex_value: str, tokens: dict[str, tuple[int, int, int]]) -> str:
    rgb = to_rgb(hex_value)
    if not rgb or not tokens:
        return ""
    name, best = min(tokens.items(), key=lambda item: sum((a - b) ** 2 for a, b in zip(rgb, item[1])))
    if best == rgb:
        return f"use token {name}"
    return f"nearest token: {name} (#{best[0]:02x}{best[1]:02x}{best[2]:02x})"


def allowed(path: str, patterns: list[str]) -> bool:
    return any(fnmatch.fnmatch(path, pattern) for pattern in patterns)


def scan_line(text: str, semantic_only: bool, tokens: dict) -> list[tuple[str, str, str]]:
    hits: list[tuple[str, str, str]] = []
    stripped = text.strip()
    if stripped.startswith(("//", "/*", "*", "<!--")):
        return hits
    arbitrary = ARBITRARY.findall(text)
    for value in arbitrary:
        if "var(--" in value or "-[--" in value:
            continue
        inner = HEX.search(value)
        fix = (inner and suggest(inner.group(0), tokens)) or "use a scale value or a token"
        hits.append(("arbitrary", value, fix))
    without = ARBITRARY.sub(" ", text)
    for match in INLINE_STYLE.finditer(without):
        if STYLE_VALUE.search(match.group(0)):
            hits.append(("inline-style", match.group(0)[:60], "move it to a class or a token"))
    without = INLINE_STYLE.sub(" ", without)
    for value in HEX.findall(without):
        hits.append(("raw-color", value, suggest(value, tokens) or "use a color token"))
    if fn := COLOR_FN.search(without):
        hits.append(("raw-color", fn.group(0).split("(")[0] + "(...)", "use a color token"))
    if semantic_only:
        for match in PALETTE.finditer(text):
            hits.append(("palette", match.group(0), "use a semantic token such as bg-primary"))
    return hits


def added_lines(repo: str, base: str) -> tuple[dict[str, list[tuple[int, str]]], list[str]]:
    def git(*args: str) -> str:
        done = subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True)
        if done.returncode != 0:
            sys.exit(f"git {' '.join(args)} failed: {done.stderr.strip()}")
        return done.stdout

    lines: dict[str, list[tuple[int, str]]] = {}
    current, number = "", 0
    for line in git("diff", "-U0", "-M", f"{base}...HEAD").splitlines():
        if line.startswith("+++ "):
            current = line[6:] if line.startswith("+++ b/") else ""
        elif hunk := re.match(r"@@ -\d+(?:,\d+)? \+(\d+)", line):
            number = int(hunk.group(1))
        elif line.startswith("+") and not line.startswith("+++") and current:
            lines.setdefault(current, []).append((number, line[1:]))
            number += 1
    new_files = [l.split("\t")[-1] for l in git("diff", "--name-status", "-M", f"{base}...HEAD").splitlines() if l.startswith("A")]
    return lines, new_files


def inventory_names(path: Path | None) -> list[str]:
    if not path or not path.is_file():
        return []
    names = re.findall(r"^\|\s*`([A-Z][A-Za-z0-9]+)`", path.read_text(encoding="utf-8"), re.M)
    return sorted(set(names), key=len, reverse=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("paths", nargs="*", help="folders or files to scan when --base is not given")
    parser.add_argument("--base", help="scan only lines added since this branch or commit")
    parser.add_argument("--repo", default=".")
    parser.add_argument("--tokens", type=Path, help="design tokens JSON, for suggestions")
    parser.add_argument("--theme-file", type=Path, action="append", default=[], help="CSS file that defines the theme; never flagged")
    parser.add_argument("--inventory", type=Path, help="components.md from the design record")
    parser.add_argument("--allow", action="append", default=[], help="glob of paths never flagged; repeatable")
    parser.add_argument("--semantic-only", action="store_true", help="also flag raw palette classes such as bg-pink-500")
    parser.add_argument("--strict", action="store_true", help="exit 1 on findings in a whole-folder scan too")
    args = parser.parse_args()
    if not args.base and not args.paths:
        parser.error("give --base REF, or one or more paths to scan")

    root = Path(args.repo).resolve()
    theme_files = [root / t if not t.is_absolute() else t for t in args.theme_file]
    tokens_path = (root / args.tokens) if args.tokens and not args.tokens.is_absolute() else args.tokens
    tokens = load_tokens(tokens_path, theme_files)
    allow = DEFAULT_ALLOW + args.allow + [str(t) for t in args.theme_file] + ([str(args.tokens)] if args.tokens else [])

    work: dict[str, list[tuple[int, str]]] = {}
    new_files: list[str] = []
    if args.base:
        work, new_files = added_lines(args.repo, args.base)
    else:
        for start in args.paths:
            base_path = root / start
            files = [base_path] if base_path.is_file() else sorted(p for p in base_path.rglob("*") if p.is_file())
            for path in files:
                try:
                    rel = path.resolve().relative_to(root).as_posix()
                except ValueError:
                    rel = path.as_posix()
                if path.suffix.lower() in SOURCE_EXT:
                    text = path.read_text(encoding="utf-8", errors="replace")
                    work[rel] = list(enumerate(text.splitlines(), 1))

    findings: list[tuple[str, int, str, str, str]] = []
    for rel, lines in sorted(work.items()):
        if Path(rel).suffix.lower() not in SOURCE_EXT or allowed(rel, allow):
            continue
        for number, text in lines:
            for kind, value, fix in scan_line(text, args.semantic_only, tokens):
                findings.append((rel, number, kind, value, fix))

    names = inventory_names((root / args.inventory) if args.inventory and not args.inventory.is_absolute() else args.inventory)
    for rel in new_files:
        stem = Path(rel).stem
        if not COMPONENT_DIR.search(rel) or Path(rel).suffix.lower() not in SOURCE_EXT:
            continue
        flat = re.sub(r"[^a-z0-9]", "", stem.lower())
        for name in names:
            if name.lower() in flat and flat != name.lower():
                findings.append((rel, 1, "duplicate", stem, f"the record already has {name}: add a variant to it, or ask"))
                break

    for rel, number, kind, value, fix in findings:
        print(f"{rel}:{number}: {kind}: {value}  ->  {fix}")
    counts: dict[str, int] = {}
    for _, _, kind, _, _ in findings:
        counts[kind] = counts.get(kind, 0) + 1
    scope = f"lines added since {args.base}" if args.base else "whole-folder scan"
    summary = ", ".join(f"{n} {k}" for k, n in sorted(counts.items())) or "no drift found"
    print(f"\n{scope}: {summary}" + (f" ({len(tokens)} tokens loaded)" if tokens else " (no tokens loaded: no suggestions)"))
    if findings and (args.base or args.strict):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
