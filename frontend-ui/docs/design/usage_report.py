#!/usr/bin/env python3
"""Report how the app uses its tokens and type: the facts usage.md holds.

    python usage_report.py            # print every section
    python usage_report.py --check    # exit 1 when usage.md is stale

Sections: token use and dead tokens, var(--font-mono) uses, typography values,
font family names, font faces on disk, FullCalendar overrides, and CSS modules
by screen group.
Reads frontend-ui/src/src and tokens.json beside this script. Tests are left
out everywhere. A regex reader, not a CSS parser. Standard library only.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
FRONTEND = HERE.parents[1]
SRC = FRONTEND / "src/src"
RECORD = HERE / "usage.md"
SYSTEM = {"styles/tokens.css", "styles/fonts.css"}

# What the text set in var(--font-mono) is, read from the TSX that renders each selector.
MONO_TEXT = {
    ("components/calendar/CalendarSidebar.module.css", ".slotTime"): "time (free slot range)",
    ("components/calendar/ExamClusterBanner.module.css", ".dates"): "date (exam dates)",
    ("components/calendar/QuickCreatePopover.module.css", ".timeMono"): "time (new event range)",
    ("components/calendar/QuickPeek.module.css", ".timeMono"): "time (event range)",
    ("components/calendar/TakeawayToast.module.css", ".counter"): "count (characters typed of max)",
    ("components/calendar/TodayLineFreshness.module.css", ".badge"): "time (relative, synced 3m ago)",
    ("components/calendar/YearView.module.css", ".courseCode"): "other (course code)",
    ("components/connections/connections.module.css", ".code"): "code (server URL, host name)",
    ("components/courses/courses.module.css", ".mono"): "count (scores, percents), and date with time in SyllabusTab",
    ("components/focus/FocusSidebar.module.css", ".eventTime"): "time (event start)",
    ("components/focus/PomodoroPanel.module.css", ".time"): "time (countdown)",
    ("components/focus/PomodoroPanel.module.css", ".stepValue"): "count (minutes or rounds setting)",
    ("components/focus/PomodoroPanel.module.css", ".historyTime"): "time (clock time of a session)",
    ("components/home/EnergyMappingWidget.module.css", ".hourTick"): "time (hour axis label)",
    ("components/home/GradeWidget.module.css", ".ringText"): "count (grade number in the ring)",
    ("components/home/GradeWidget.module.css", ".grade"): "count (grade percent)",
    ("components/home/UpNextWidget.module.css", ".time"): "time (event start)",
    ("components/modals/AutopilotReviewModal.module.css", ".itemWhen"): "time (proposed range)",
    ("components/modals/AvailabilityModal.module.css", ".shareCode"): "code (share link URL)",
    ("components/modals/CounterProposalModal.module.css", ".slotTime"): "time (slot range)",
    ("components/modals/EventEditorModal.module.css", ".count"): "count (checklist done of total)",
    ("components/modals/EventEditorModal.module.css", ".durationHint"): "time (duration)",
    ("components/modals/FileImport.module.css", ".rowDate"): "date (imported event date)",
    ("components/modals/MissedEventsModal.module.css", ".itemWhen"): "time (missed event start)",
    ("components/modals/MissedEventsModal.module.css", ".slot"): "time (suggested range)",
    ("components/modals/StudyBlockModal.module.css", ".blockDate"): "date (block date)",
    ("components/modals/SyncMergeModal.module.css", ".colHeaders"): "other (column headers Field, Local, Incoming)",
    ("components/modals/SyncMergeModal.module.css", ".fieldName"): "other (field label such as Title)",
    ("components/modals/SyncMergeModal.module.css", ".matchesLabel"): "other (the word matches)",
    ("components/modals/TimeBlockTemplateModal.module.css", ".count"): "count (number of blocks)",
    ("components/NotifPanel.module.css", ".rowTime"): "time (relative)",
    ("components/settings/settings.module.css", ".mono"): "code (app version)",
    ("components/settings/settings.module.css", ".logView"): "code (log lines)",
    ("components/settings/settings.module.css", ".pairCode"): "code (6-digit pairing code)",
    ("components/shared/DensityHeatmap.module.css", ".heatmapCell"): "date (day of month in a heatmap cell)",
    ("components/shared/Kbd.module.css", ".kbd"): "key hint",
    ("components/shared/MentionTextarea.module.css", ".optionDate"): "date (YYYY-MM-DD)",
    ("components/shared/SourceBadge.module.css", ".time"): "time (relative, synced 2m ago)",
    ("components/shell/JumpToDate.module.css", ".dateInput"): "date (typed date input)",
    ("components/tasks/HabitsPanel.module.css", ".target"): "count (done of weekly target)",
    ("components/tasks/TaskCard.module.css", ".estimate"): "time (duration estimate)",
    ("components/topbar/SearchDropdown.module.css", ".rowSub"): "date (event date and time, or the word Timeline)",
    ("components/topbar/SyncCenter.module.css", ".connEmail"): "other (account email)",
    ("components/ui/Button.module.css", ".kbd"): "key hint",
    ("components/ui/Controls.module.css", ".segKbd"): "key hint",
    ("components/ui/Menu.module.css", ".itemKbd"): "key hint",
    ("pages/AccountSettingsPage.module.css", ".mono"): "other (account email)",
    ("pages/CalendarPage.module.css", ":global(.fc .fc-timegrid-slot-label-cushion)"): "time (time-grid hour labels)",
    ("pages/CalendarPage.module.css", ":global(.fc .fc-list-event-time)"): "time (list view event time)",
    ("pages/CalendarPage.module.css", ".pillTime"): "time (event pill start)",
    ("pages/CalendarPage.module.css", ".pillChk"): "count (checklist done of total, in the pill)",
    ("pages/CalendarPage.module.css", ".deadlineChip"): "time (starts in, in the pill)",
    ("pages/CalendarPage.module.css", ".travelChip"): "time (travel minutes, in the pill)",
    ("pages/CoursesPage.module.css", ".courseCode"): "other (course code)",
    ("pages/SyncReviewPage.module.css", ".rowScore"): "count (match percent)",
    ("pages/SyncReviewPage.module.css", ".rowTime"): "date (event date and time)",
    ("pages/SyncReviewPage.module.css", ".detailScore"): "count (match percent)",
    ("pages/SyncReviewPage.module.css", ".code"): "code (field name)",
    ("styles/primitives.css", ".loom-mono"): "other (global class that nothing uses)",
}

GROUPS = [
    ("shell, top bar, settings and connections",
     r"^(App\.module|components/(shell|topbar|settings|connections)/|components/(CommandPalette|NotifPanel|ConfirmBar)\.|"
     r"components/shared/TopBar\.|pages/(SettingsPage|AccountSettingsPage|ConnectionsPages|SignInPage|OnboardingPage)\.)"),
    ("calendar", r"^(components/calendar/|pages/(Calendar|SyncReview)Page)"),
    ("modals and sheets", r"^components/modals/"),
    ("home, tasks and focus", r"^(components/(home|tasks|focus)/|pages/(Home|TaskBoard|Focus)Page)"),
    ("courses, journal and inbox", r"^(components/(courses|journal|inbox)/|pages/(Courses|Journal|Inbox)Page)"),
    ("components/ui and components/shared", r"^components/(ui|shared|sidebar)/"),
]

FAMILY_NAMES = [
    "Inter", "JetBrains Mono", "OpenDyslexic", "SF Mono", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "Courier New",
    "ui-monospace", "ui-sans-serif", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto",
    "Helvetica Neue", "Helvetica", "Arial", "sans-serif", "monospace",
]
TYPE_PROPS = ["font-size", "font-weight", "line-height", "letter-spacing", "font-feature-settings", "font-variant-numeric", "font"]


def is_test(path: Path) -> bool:
    rel = path.relative_to(SRC).as_posix() if SRC in path.parents else path.name
    return "__tests__" in path.parts or ".test." in path.name or rel.startswith("test/")


def files(*suffixes: str) -> list[Path]:
    return sorted(p for p in SRC.rglob("*") if p.suffix in suffixes and not is_test(p))


def rel(path: Path) -> str:
    return path.relative_to(SRC).as_posix()


def blank_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), text, flags=re.S)


def rules(css: str):
    """(line, selector, body, body_offset) for every innermost {} block."""
    for m in re.finditer(r"([^{};]*)\{([^{}]*)\}", css):
        selector = " ".join(m.group(1).split())
        start = m.start(1) + len(m.group(1)) - len(m.group(1).lstrip())
        yield css.count("\n", 0, start) + 1, selector, m.group(2), m.start(2)


def declarations(css: str):
    for _, selector, body, offset in rules(css):
        for d in re.finditer(r"([^;:{}]+?)\s*:\s*([^;]+)", body):
            prop = d.group(1).strip()
            if re.fullmatch(r"-{0,2}[a-zA-Z][\w-]*", prop):
                lead = len(d.group(1)) - len(d.group(1).lstrip())
                yield css.count("\n", 0, offset + d.start(1) + lead) + 1, selector, prop.lower(), " ".join(d.group(2).split())


def css_texts() -> dict[str, str]:
    return {rel(p): blank_comments(p.read_text(encoding="utf-8")) for p in files(".css")}


def token_names() -> list[str]:
    tokens = json.loads((HERE / "tokens.json").read_text(encoding="utf-8"))
    names = []
    for group, members in tokens.items():
        if group.startswith("$"):
            continue
        names += [token["$extensions"]["loomassist"]["css"] for token in members.values()]
    return names


def token_section() -> str:
    names = token_names()
    css = css_texts()
    ts = {rel(p): p.read_text(encoding="utf-8") for p in files(".ts", ".tsx")}
    decls: Counter = Counter()
    where: dict[str, set[str]] = defaultdict(set)
    inside: dict[str, set[str]] = defaultdict(set)
    ts_refs: Counter = Counter()
    for path, text in css.items():
        for _, _, prop, value in declarations(text):
            for name in set(re.findall(r"var\(\s*(--[\w-]+)", value)):
                if path == "styles/tokens.css":
                    if prop.startswith("--"):
                        inside[name].add(prop)
                else:
                    decls[name] += 1
                    where[name].add(path)
    for path, text in ts.items():
        for name in re.findall(r"var\(\s*(--[\w-]+)|getPropertyValue\(\s*['\"](--[\w-]+)", text):
            name = name[0] or name[1]
            ts_refs[name] += 1
            where[name].add(path)
    live = {n for n in names if where[n]}
    grew = True
    while grew:
        grew = False
        for name in names:
            if name not in live and inside[name] & live:
                live.add(name)
                grew = True
    lines = ["| Token | Files | CSS declarations | TS references | Read by tokens |", "|---|---|---|---|---|"]
    for name in names:
        readers = ", ".join(f"`{r}`" for r in sorted(inside[name])) or "-"
        lines.append(f"| `{name}` | {len(where[name])} | {decls[name]} | {ts_refs[name]} | {readers} |")
    dead = [n for n in names if n not in live]
    lines += ["", f"Dead tokens, set in `tokens.css` and read nowhere, not even through another live token: {len(dead)}.", ""]
    lines += [f"- `{n}`" for n in dead] or ["- none"]
    only_tokens = [n for n in names if not where[n] and n in live]
    lines += ["", f"Tokens read only by other tokens: {len(only_tokens)}.", ""]
    lines += [f"- `{n}`, read by " + ", ".join(f"`{r}`" for r in sorted(inside[n])) for n in only_tokens] or ["- none"]
    return "\n".join(lines)


def mono_section() -> str:
    lines = ["| File | Line | Selector | Text |", "|---|---|---|---|"]
    kinds: Counter = Counter()
    seen = set()
    for path, css in css_texts().items():
        for m in re.finditer(r"var\(--font-mono\)", css):
            line = css.count("\n", 0, m.start()) + 1
            head = css[:m.start()]
            brace = head.rfind("{")
            start = max(head.rfind("}", 0, brace), head.rfind(";", 0, brace))
            selector = " ".join(head[start + 1:brace].split())
            text = MONO_TEXT.get((path, selector), "UNCLASSIFIED")
            lines.append(f"| {path} | {line} | `{selector}` | {text} |")
            kinds[text.split(" (")[0]] += 1
            seen.add(path)
    summary = ", ".join(f"{k} {n}" for k, n in kinds.most_common())
    total = sum(kinds.values())
    return f"{total} uses in {len(seen)} files. By text: {summary}.\n\n" + "\n".join(lines)


def type_section() -> str:
    counts: dict[str, Counter] = {p: Counter() for p in TYPE_PROPS}
    for path, css in css_texts().items():
        if path in SYSTEM:
            continue
        for _, _, prop, value in declarations(css):
            if prop in counts:
                counts[prop][value.replace(" !important", "")] += 1
    out = []
    for prop in TYPE_PROPS:
        total = sum(counts[prop].values())
        out += [f"#### `{prop}`: {total} declarations, {len(counts[prop])} values", "", "| Value | Count |", "|---|---|"]
        out += [f"| `{v}` | {n} |" for v, n in sorted(counts[prop].items(), key=lambda i: (-i[1], i[0]))] or ["| - | 0 |"]
        out.append("")
    return "\n".join(out).rstrip()


def family_section() -> str:
    pattern = re.compile(r"(?<![\w-])(" + "|".join(re.escape(n) for n in FAMILY_NAMES) + r")(?![\w-])")
    targets = [FRONTEND / "src/index.html"] + files(".css", ".ts", ".tsx")
    lines = ["| File | Line | Names | Text |", "|---|---|---|---|"]
    for path in targets:
        name = path.relative_to(FRONTEND).as_posix() if path.parent == FRONTEND / "src" else rel(path)
        if name in SYSTEM:
            continue
        text = path.read_text(encoding="utf-8")
        is_css = path.suffix == ".css"
        for number, line in enumerate(text.splitlines(), 1):
            found = pattern.findall(line)
            if not found:
                continue
            if not is_css and not re.search(r"font|family", line, re.I):
                continue
            shown = " ".join(line.split())[:110].replace("|", "\\|")
            lines.append(f"| {name} | {number} | {', '.join(dict.fromkeys(found))} | `{shown}` |")
    decls = Counter()
    for path, css in css_texts().items():
        if path in SYSTEM:
            continue
        for _, _, prop, value in declarations(css):
            if prop == "font-family":
                decls[value] += 1
    tail = ", ".join(f"`{v}` {n}" for v, n in decls.most_common())
    return "\n".join(lines) + f"\n\n`font-family` declarations outside `tokens.css` and `fonts.css`, by value: {tail}."


def faces_section() -> str:
    """Each @font-face in fonts.css, whether its file exists, and the weights mono text asks for."""
    styles = SRC / "styles"
    css = blank_comments((styles / "fonts.css").read_text(encoding="utf-8"))
    lines = ["| Family | Weight | File | On disk |", "|---|---|---|---|"]
    for block in re.findall(r"@font-face\s*\{([^}]*)\}", css):
        family = re.search(r"font-family\s*:\s*['\"]?([^;'\"]+)", block).group(1)
        weight = re.search(r"font-weight\s*:\s*([^;]+)", block).group(1).strip()
        urls = re.findall(r"url\(\s*['\"]?([^'\")]+)", block)
        local = "local(" in block
        for url in urls:
            present = "yes" if (styles / url).resolve().is_file() else "**no**"
            lines.append(f"| {family} | {weight} | `{url}` | {present} |")
        if not urls or local:
            lines.append(f"| {family} | {weight} | `local()` | - |")
    mono = Counter()
    for _, css_text in css_texts().items():
        for _, _, body, _ in rules(css_text):
            if "var(--font-mono)" in body:
                weight = re.search(r"font-weight\s*:\s*([^;]+)", body)
                mono[weight.group(1).strip() if weight else "not set"] += 1
    tail = ", ".join(f"`{w}` {n}" for w, n in sorted(mono.items()))
    return "\n".join(lines) + f"\n\n`font-weight` in the rules that set `var(--font-mono)`: {tail}."


def fc_section() -> str:
    lines = ["| File | Selectors naming `.fc` | `--fc-*` set |", "|---|---|---|"]
    for path, css in css_texts().items():
        selectors = [s for _, sel, _, _ in rules(css) for s in sel.split(",") if re.search(r"\.fc(?![\w])|\.fc-", s)]
        fc_vars = [f"`{p}: {v}`" for _, _, p, v in declarations(css) if p.startswith("--fc-")]
        if selectors or fc_vars:
            lines.append(f"| {path} | {len(selectors)} | {'<br>'.join(fc_vars) or '-'} |")
    injected = []
    for path in files(".tsx"):
        text = path.read_text(encoding="utf-8")
        for block in re.findall(r"<style>\{`(.*?)`\}</style>", text, re.S):
            injected += [(rel(path), s.strip()) for s in re.findall(r"([^{}]+)\{", block) if ".fc" in s]
    by_file = Counter(p for p, _ in injected)
    for path, n in sorted(by_file.items()):
        lines.append(f"| {path} (a `<style>` element written from TSX) | {n} | - |")
    return "\n".join(lines)


def group_section() -> str:
    modules = sorted(rel(p) for p in SRC.rglob("*.module.css"))
    table: dict[str, list[str]] = {g: [] for g, _ in GROUPS}
    loose = []
    for module in modules:
        group = next((g for g, pattern in GROUPS if re.search(pattern, module)), None)
        (table[group] if group else loose).append(module)
    lines = ["| Group | Modules | Files |", "|---|---|---|"]
    for group, members in table.items():
        lines.append(f"| {group} | {len(members)} | {'<br>'.join(members)} |")
    if loose:
        lines.append(f"| UNGROUPED | {len(loose)} | {'<br>'.join(loose)} |")
    return f"{len(modules)} CSS modules.\n\n" + "\n".join(lines)


def sections() -> dict[str, str]:
    return {
        "tokens": token_section(),
        "mono": mono_section(),
        "type": type_section(),
        "families": family_section(),
        "faces": faces_section(),
        "fc": fc_section(),
        "groups": group_section(),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--check", action="store_true", help="exit 1 when usage.md is stale")
    args = parser.parse_args()
    generated = sections()
    if not args.check:
        for name, text in generated.items():
            print(f"<!-- {name} -->\n{text}\n")
        return 0
    record = RECORD.read_text(encoding="utf-8") if RECORD.is_file() else ""
    stale = [name for name, text in generated.items() if text not in record]
    if "UNCLASSIFIED" in generated["mono"]:
        stale.append("a font-mono use has no MONO_TEXT entry")
    if "UNGROUPED" in generated["groups"]:
        stale.append("a CSS module matches no GROUPS pattern")
    if stale:
        print("usage.md is stale: " + ", ".join(stale), file=sys.stderr)
        return 1
    print("usage.md matches the source")
    return 0


if __name__ == "__main__":
    sys.exit(main())
