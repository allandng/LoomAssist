#!/usr/bin/env python3
"""Count the design literals that design_drift.py does not see.

    python drift_measure.py                 # print the tables drift-baseline.md holds
    python drift_measure.py --list RULE     # every hit of one rule, with file and line
    python drift_measure.py --check         # exit 1 when drift-baseline.md is stale

Rules, over the app source in frontend-ui/src/src (tests left out):
  color      hex, color functions, named colors and %23 hex in data URIs, in CSS
             declaration values; hex and color functions in .ts/.tsx
  px         px lengths in CSS values, outside radius and shadow declarations,
             split by whether the value sits on a token scale
  radius     border-radius declarations holding a literal length
  duration   ms or s literals in transition and animation declarations
  shadow     box-shadow, text-shadow and drop-shadow() values that are not one var()
  style      JSX style={{...}} props with at least one static property
  kit-prop   literal values passed to kit props that become an inline style
             (Skeleton width, Avatar size, ...) or an SVG size (Icon size)

styles/tokens.css and styles/fonts.css define the system and are skipped.
The token scales come from tokens.json beside this script.
Also tabulates drift-scan.txt, the raw design_drift.py output, per rule and file.
A regex reader, not a CSS or TSX parser. Standard library only.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1] / "src/src"
RECORD = HERE / "drift-baseline.md"
SCAN = HERE / "drift-scan.txt"
SKIP = {"styles/tokens.css", "styles/fonts.css"}
RULES = ("color", "px", "radius", "duration", "shadow", "style", "kit-prop")

NAMED = set("""aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown
burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod
darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon
darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray
dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green
greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon
lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon
lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta
maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen
mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab
orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna
silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet
wheat white whitesmoke yellow yellowgreen""".split())
HEX = re.compile(r"(?<![\w&%])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b")
URI_HEX = re.compile(r"%23(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")
COLOR_FN = re.compile(r"\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(")
WORD = re.compile(r"(?<![\w.#'\"-])([a-zA-Z]+)(?![\w-])")
PX = re.compile(r"(?<![\w.-])(-?\d*\.?\d+)px\b")
LENGTH = re.compile(r"(?<![\w.-])(\d*\.?\d+)(px|%|rem|em)\b")
TIME = re.compile(r"(?<![\w.-])(\d*\.?\d+)(ms|s)\b")
VAR_ONLY = re.compile(r"^\s*var\(--[\w-]+\)\s*$")


@dataclass(frozen=True)
class Hit:
    rule: str
    path: str
    line: int
    value: str
    note: str = ""


def app_files(suffixes: set[str]) -> list[Path]:
    out = []
    for path in sorted(SRC.rglob("*")):
        rel = path.relative_to(SRC).as_posix()
        if path.suffix not in suffixes or rel in SKIP or rel.startswith("test/"):
            continue
        if "__tests__" in path.parts or ".test." in path.name:
            continue
        out.append(path)
    return out


def blank_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), text, flags=re.S)


def declarations(css: str):
    """(line, property, value) for every declaration in an innermost {} body."""
    for body in re.finditer(r"\{([^{}]*)\}", css):
        offset = body.start(1)
        for decl in re.finditer(r"([^;:{}]+?)\s*:\s*([^;]+)", body.group(1)):
            prop = decl.group(1).strip()
            if not re.fullmatch(r"-{0,2}[a-zA-Z][\w-]*", prop):
                continue
            lead = len(decl.group(1)) - len(decl.group(1).lstrip())
            line = css.count("\n", 0, offset + decl.start(1) + lead) + 1
            yield line, prop.lower(), " ".join(decl.group(2).split())


def scales() -> tuple[set[float], dict[float, str]]:
    tokens = json.loads((HERE / "tokens.json").read_text(encoding="utf-8"))
    names: dict[float, str] = {}
    for group in ("space", "size", "font-size", "radius", "layout"):
        for name, token in tokens[group].items():
            value = token["$value"]
            if value["unit"] == "px":
                names.setdefault(float(value["value"]), f"--{name}")
    return {0.0, *names}, names


def css_hits() -> list[Hit]:
    on_scale, _ = scales()
    hits: list[Hit] = []
    for path in app_files({".css"}):
        rel = path.relative_to(SRC).as_posix()
        css = blank_comments(path.read_text(encoding="utf-8"))
        for line, prop, value in declarations(css):
            bare = re.sub(r"var\(--[\w-]+", "var(", value)
            uri = re.sub(r"url\([^)]*\)", "url()", bare)
            for m in HEX.finditer(uri):
                hits.append(Hit("color", rel, line, m.group(0), prop))
            for m in URI_HEX.finditer(bare):
                hits.append(Hit("color", rel, line, m.group(0), f"{prop} (data URI)"))
            for m in COLOR_FN.finditer(uri):
                hits.append(Hit("color", rel, line, m.group(0) + "...)", prop))
            if prop not in {"font-family", "font", "content", "grid-template-areas", "transition", "transition-property",
                            "animation", "animation-name", "will-change"} and not prop.startswith("--"):
                for m in WORD.finditer(re.sub(r"\([^()]*\)", "()", uri)):
                    if m.group(1).lower() in NAMED:
                        hits.append(Hit("color", rel, line, m.group(1), prop))
            is_radius = re.fullmatch(r"border(?:-[a-z]+)*-radius", prop) is not None
            is_shadow = prop in {"box-shadow", "text-shadow"} or "drop-shadow(" in value
            if not is_radius and not is_shadow:
                for m in PX.finditer(value):
                    number = float(m.group(1))
                    hits.append(Hit("px", rel, line, f"{m.group(1)}px", "on scale" if abs(number) in on_scale else "off scale"))
            if is_radius and LENGTH.search(re.sub(r"var\([^)]*\)", "", value)):
                hits.append(Hit("radius", rel, line, value))
            if prop.startswith(("transition", "animation")):
                for m in TIME.finditer(value):
                    hits.append(Hit("duration", rel, line, m.group(0), prop))
            if is_shadow and not VAR_ONLY.match(value) and value not in {"none", "inherit", "initial", "unset"}:
                hits.append(Hit("shadow", rel, line, value, prop))
    return hits


def balanced(text: str, start: int) -> int:
    depth = 0
    for i in range(start, len(text)):
        depth += text[i] == "{"
        depth -= text[i] == "}"
        if depth == 0:
            return i
    return len(text)


def split_top(body: str) -> list[str]:
    parts, depth, start = [], 0, 0
    for i, ch in enumerate(body):
        depth += ch in "{(["
        depth -= ch in "})]"
        if ch == "," and depth == 0:
            parts.append(body[start:i])
            start = i + 1
    parts.append(body[start:])
    return [p.strip() for p in parts if p.strip()]


STATIC = re.compile(r"""'[^'\n]*'|"[^"\n]*"|`[^`$]*`|-?\d+(?:\.\d+)?""")


def tsx_hits() -> list[Hit]:
    hits: list[Hit] = []
    for path in app_files({".ts", ".tsx"}):
        rel = path.relative_to(SRC).as_posix()
        text = blank_comments(path.read_text(encoding="utf-8"))
        text = re.sub(r"(?<![:\w])//[^\n]*", lambda m: " " * len(m.group(0)), text)
        for m in HEX.finditer(text):
            hits.append(Hit("color", rel, text.count("\n", 0, m.start()) + 1, m.group(0), "ts literal"))
        for m in COLOR_FN.finditer(text):
            hits.append(Hit("color", rel, text.count("\n", 0, m.start()) + 1, m.group(0) + "...)", "ts literal"))
        for m in re.finditer(r"style=\{\{", text):
            end = balanced(text, m.start() + 6)
            static = []
            for part in split_top(text[m.start() + 8:end - 1]):
                key, sep, value = part.partition(":")
                if sep and STATIC.fullmatch(value.strip()):
                    static.append(f"{key.strip()}: {value.strip()}")
            if static:
                hits.append(Hit("style", rel, text.count("\n", 0, m.start()) + 1, ", ".join(static), str(len(static))))
        for m in re.finditer(rf"<({'|'.join(STYLE_PROPS)})(?=[\s/>])", text):
            tag = text[m.start():jsx_tag_end(text, m.start())]
            for prop, literal in re.findall(r"(\w+)=(\"[^\"]*\"|\{\s*(?:-?\d+(?:\.\d+)?|'[^']*'|\"[^\"]*\")\s*\})", tag):
                if prop in STYLE_PROPS[m.group(1)]:
                    value = literal.strip("{} ")
                    hits.append(Hit("kit-prop", rel, text.count("\n", 0, m.start()) + 1, f"{m.group(1)} {prop}={value}", m.group(1)))
    return hits


# Kit props that the kit writes into an inline style or an SVG size attribute.
STYLE_PROPS = {
    "Skeleton": {"width", "height", "radius"}, "Avatar": {"size"}, "TLDot": {"size"}, "ProgressRing": {"size", "stroke"},
    "ProgressBar": {"height"}, "Spinner": {"size"}, "Menu": {"width"}, "Popover": {"width"},
    "Icon": {"size", "strokeWidth"}, "IconButton": {"iconSize"},
}


def jsx_tag_end(text: str, start: int) -> int:
    depth = 0
    for i in range(start, len(text)):
        depth += text[i] == "{"
        depth -= text[i] == "}"
        if text[i] == ">" and depth == 0:
            return i + 1
    return len(text)


def all_hits() -> list[Hit]:
    return css_hits() + tsx_hits()


def per_rule(hits: list[Hit]) -> str:
    lines = ["| Rule | Hits | Files | Detail |", "|---|---|---|---|"]
    for rule in RULES:
        mine = [h for h in hits if h.rule == rule]
        files = len({h.path for h in mine})
        if rule == "px":
            off = sum(h.note == "off scale" for h in mine)
            detail = f"{off} off every scale, {len(mine) - off} on a scale value"
        elif rule == "color":
            ts = sum(h.note == "ts literal" for h in mine)
            detail = f"{len(mine) - ts} in CSS, {ts} in .ts/.tsx"
        elif rule == "style":
            detail = f"{sum(int(h.note) for h in mine)} static properties"
        elif rule == "kit-prop":
            detail = ", ".join(f"{name} {n}" for name, n in Counter(h.note for h in mine).most_common())
        else:
            detail = "-"
        lines.append(f"| {rule} | {len(mine)} | {files} | {detail} |")
    return "\n".join(lines)


def per_file(hits: list[Hit]) -> str:
    table: dict[str, Counter] = defaultdict(Counter)
    for h in hits:
        key = "px off scale" if h.rule == "px" and h.note == "off scale" else h.rule
        if h.rule == "px" and h.note != "off scale":
            continue
        table[h.path][key] += 1
    cols = ["color", "px off scale", "radius", "duration", "shadow", "style", "kit-prop"]
    lines = ["| File | " + " | ".join(cols) + " |", "|---|" + "---|" * len(cols)]
    for path in sorted(table):
        lines.append(f"| {path} | " + " | ".join(str(table[path][c] or "") for c in cols) + " |")
    totals = Counter()
    for counter in table.values():
        totals.update(counter)
    lines.append("| **all files** | " + " | ".join(str(totals[c]) for c in cols) + " |")
    return "\n".join(lines)


def values(hits: list[Hit], rule: str, note: str | None = None, top: int = 25) -> str:
    counts = Counter(h.value.lower() if rule == "color" else h.value for h in hits if h.rule == rule and (note is None or h.note == note))
    shown = counts.most_common(top)
    rest = sum(counts.values()) - sum(n for _, n in shown)
    text = ", ".join(f"`{v}` {n}" for v, n in shown) or "none"
    return text + (f", and {rest} more across {len(counts) - len(shown)} other values" if rest else "")


def value_lines(hits: list[Hit]) -> str:
    _, names = scales()
    on = Counter(float(h.value[:-2]) for h in hits if h.rule == "px" and h.note == "on scale")
    mapped = ", ".join(f"`{v:g}px` {n} ({names.get(abs(v), 'zero')})" for v, n in sorted(on.items(), key=lambda i: -i[1]))
    return "\n".join([
        f"- color values: {values(hits, 'color')}",
        f"- px off scale: {values(hits, 'px', 'off scale')}",
        f"- px on a scale value, with the token it equals: {mapped}",
        f"- radius declarations: {values(hits, 'radius')}",
        f"- durations: {values(hits, 'duration')}",
        f"- shadows: {values(hits, 'shadow', top=40)}",
        f"- kit props: {values(hits, 'kit-prop', top=40)}",
    ])


def style_lines(hits: list[Hit]) -> str:
    rows = sorted((h for h in hits if h.rule == "style"), key=lambda h: (h.path, h.line))
    if not rows:
        return "No `style={{...}}` prop in the app holds a static value."
    lines = ["| File | Line | Static properties |", "|---|---|---|"]
    for h in rows:
        lines.append(f"| {h.path} | {h.line} | `{h.value}` |")
    return "\n".join(lines)


def scanner_tables() -> str:
    rows = [re.match(r"(.+?):(\d+): ([\w-]+): (.*?)  ->  (.*)", line) for line in SCAN.read_text(encoding="utf-8").splitlines()]
    rows = [r for r in rows if r]
    by_rule = Counter(r.group(3) for r in rows)
    by_file = Counter((r.group(1).removeprefix("frontend-ui/src/src/"), r.group(3)) for r in rows)
    lines = ["| Rule | Findings |", "|---|---|"]
    lines += [f"| {rule} | {by_rule.get(rule, 0)} |" for rule in ("raw-color", "arbitrary", "inline-style", "palette", "duplicate")]
    lines += ["", "| File | Rule | Findings |", "|---|---|---|"]
    lines += [f"| {path} | {rule} | {n} |" for (path, rule), n in sorted(by_file.items())]
    return "\n".join(lines)


def var_names() -> str:
    """Custom property names read through var() against every place one is set."""
    declared: set[str] = set()
    read: dict[str, set[str]] = defaultdict(set)
    for path in sorted(p for p in SRC.rglob("*") if p.suffix in {".css", ".ts", ".tsx"}):
        text = blank_comments(path.read_text(encoding="utf-8"))
        if path.suffix == ".css":
            declared |= set(re.findall(r"(--[\w-]+)\s*:", text))
        declared |= set(re.findall(r"['\"](--[\w-]+)['\"]\s*:", text))
        declared |= set(re.findall(r"setProperty\(\s*['\"`](--[\w-]+)", text))
        for name in re.findall(r"var\(\s*(--[\w-]+)", text):
            read[name].add(path.relative_to(SRC).as_posix())
    missing = sorted(n for n in read if n not in declared)
    tail = ": " + ", ".join(f"`{n}`" for n in missing) if missing else ""
    return f"{len(read)} custom property names are read through `var()`, and {len(missing)} of them are never set{tail}."


def tables() -> dict[str, str]:
    hits = all_hits()
    return {
        "scanner": scanner_tables(),
        "rules": per_rule(hits),
        "values": value_lines(hits),
        "files": per_file(hits),
        "styles": style_lines(hits),
        "vars": var_names(),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--list", choices=RULES, help="print every hit of one rule")
    parser.add_argument("--check", action="store_true", help="exit 1 when drift-baseline.md is stale")
    args = parser.parse_args()
    if args.list:
        for h in all_hits():
            if h.rule == args.list:
                print(f"{h.path}:{h.line}: {h.value}" + (f"  ({h.note})" if h.note else ""))
        return 0
    generated = tables()
    if not args.check:
        for name, table in generated.items():
            print(f"<!-- {name} -->\n{table}\n")
        return 0
    record = RECORD.read_text(encoding="utf-8") if RECORD.is_file() else ""
    stale = [name for name, table in generated.items() if table not in record]
    if stale:
        print("drift-baseline.md is stale: " + ", ".join(stale), file=sys.stderr)
        return 1
    print("drift-baseline.md matches the source")
    return 0


if __name__ == "__main__":
    sys.exit(main())
