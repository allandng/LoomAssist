#!/usr/bin/env python3
"""Export styles/tokens.css to tokens.json in the Design Tokens (DTCG) format.

    python export_tokens.py            # write tokens.json beside this script
    python export_tokens.py --check    # exit 1 when tokens.json is stale

tokens.css stays the source of truth. Each token is resolved the way a browser
computes it on <body> in each theme, the same model as
styles/__tests__/themeCascade.ts: the theme class sits on <body>, and a custom
property inherits from <html> with its var() already substituted there.

A selector or a value this script does not understand stops the export
(exit 2), so a new kind of token needs a decision here instead of being
dropped. Standard library only.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
SOURCE = REPO / "frontend-ui/src/src/styles/tokens.css"
OUT = HERE / "tokens.json"

# Theme name -> the class on <body>. light and high-contrast are exclusive
# (lib/theme.ts); font-dyslexic can sit beside either, and only sets a font.
THEMES: dict[str, str | None] = {
    "dark": None,
    "light": "light-mode",
    "high-contrast": "high-contrast",
    "dyslexic": "font-dyslexic",
}


@dataclass(frozen=True)
class Decl:
    name: str
    raw: str
    selector: str
    line: int


@dataclass(frozen=True)
class Rule:
    element: str  # "html" | "body"
    body_class: str | None
    specificity: int
    order: int
    decls: tuple[Decl, ...]


Computed = dict[str, tuple[Decl, str]]  # name -> (winning declaration, resolved value)


def parse_rules(css: str) -> list[Rule]:
    blanked = re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group()), css, flags=re.S)
    rules: list[Rule] = []
    order = 0
    for block in re.finditer(r"([^{}]+)\{([^{}]*)\}", blanked):
        selector = " ".join(block.group(1).split())
        decls = tuple(
            Decl(m.group(1), " ".join(m.group(2).split()), selector, blanked.count("\n", 0, block.start(2) + m.start()) + 1)
            for m in re.finditer(r"(--[\w-]+)\s*:\s*([^;]+)", block.group(2))
        )
        for part in (p.strip() for p in selector.split(",")):
            body = re.fullmatch(r"body(?:\.([\w-]+))?", part)
            if part == ":root":
                rules.append(Rule("html", None, 10, order, decls))
            elif part == "html":
                rules.append(Rule("html", None, 1, order, decls))
            elif body:
                rules.append(Rule("body", body.group(1), 11 if body.group(1) else 1, order, decls))
            else:
                raise ValueError(f"line {decls[0].line if decls else '?'}: selector {part!r} is not :root, html or body[.class]")
            order += 1
    return rules


def declared(rules: list[Rule], element: str, body_class: str | None) -> dict[str, Decl]:
    out: dict[str, Decl] = {}
    applies = [r for r in rules if r.element == element and r.body_class in (None, body_class)]
    for rule in sorted(applies, key=lambda r: (r.specificity, r.order)):
        out.update((d.name, d) for d in rule.decls)
    return out


def compute(own: dict[str, Decl], inherited: Computed) -> Computed:
    done: Computed = dict(inherited)

    def resolve(name: str, stack: tuple[str, ...]) -> str:
        if name not in own:
            if name not in inherited:
                raise ValueError(f"{stack[-1]} uses {name}, which no rule declares")
            return inherited[name][1]
        if name in stack:
            raise ValueError("var() cycle: " + " -> ".join((*stack, name)))
        return re.sub(r"var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)", lambda m: resolve(m.group(1), (*stack, name)), own[name].raw)

    for name, decl in own.items():
        done[name] = (decl, resolve(name, ()))
    return done


def theme_tokens(rules: list[Rule], body_class: str | None) -> Computed:
    html = compute(declared(rules, "html", None), {})
    return compute(declared(rules, "body", body_class), html)


# ── Values: CSS text -> DTCG value ─────────────────────────────────────────

def num(text: str) -> int | float:
    value = float(text)
    return int(value) if value.is_integer() else value


def length(text: str) -> dict:
    m = re.fullmatch(r"(-?\d*\.?\d+)(px)?", text)
    if not m or (m.group(2) is None and float(m.group(1)) != 0):
        raise ValueError(f"not a px length: {text!r}")
    return {"value": num(m.group(1)), "unit": "px"}


def rgba(text: str) -> tuple[float, float, float, float]:
    v = text.strip()
    if v == "transparent":
        return (0, 0, 0, 0)
    if m := re.fullmatch(r"#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})", v):
        h = m.group(1)
        h = "".join(c * 2 for c in h) if len(h) <= 4 else h
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), int(h[6:8], 16) / 255 if len(h) == 8 else 1)
    if m := re.fullmatch(r"rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)", v):
        return (float(m.group(1)), float(m.group(2)), float(m.group(3)), float(m.group(4) or 1))
    if m := re.fullmatch(r"color-mix\(\s*in srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+?)\s*\)", v):
        a, b, p = rgba(m.group(1)), rgba(m.group(3)), float(m.group(2)) / 100
        alpha = a[3] * p + b[3] * (1 - p)
        if alpha == 0:
            return (0, 0, 0, 0)
        mix = [(x * a[3] * p + y * b[3] * (1 - p)) / alpha for x, y in zip(a[:3], b[:3])]
        return (mix[0], mix[1], mix[2], alpha)
    raise ValueError(f"not a color: {text!r}")


def color(text: str) -> dict:
    r, g, b, a = rgba(text)
    value: dict = {"colorSpace": "srgb", "components": [round(c / 255, 4) for c in (r, g, b)], "alpha": round(a, 4)}
    if a == 1:
        value["hex"] = "#%02x%02x%02x" % (round(r), round(g), round(b))
    return value


def split_top(text: str, sep: str = ",") -> list[str]:
    parts, depth, start = [], 0, 0
    for i, ch in enumerate(text):
        depth += ch == "("
        depth -= ch == ")"
        if ch == sep and depth == 0:
            parts.append(text[start:i].strip())
            start = i + 1
    parts.append(text[start:].strip())
    return parts


def shadow(text: str) -> list[dict]:
    layers = []
    for layer in split_top(text):
        words = re.findall(r"[\w#.-]+\([^)]*\)|\S+", layer)
        inset = "inset" in words
        words = [w for w in words if w != "inset"]
        lengths = [length(w) for w in words if re.fullmatch(r"-?\d*\.?\d+(px)?", w)]
        colors = [w for w in words if not re.fullmatch(r"-?\d*\.?\d+(px)?", w)]
        if len(colors) != 1 or not 2 <= len(lengths) <= 4:
            raise ValueError(f"not a shadow layer: {layer!r}")
        zero = {"value": 0, "unit": "px"}
        x, y, blur, spread = (lengths + [zero, zero])[:4]
        entry = {"color": color(colors[0]), "offsetX": x, "offsetY": y, "blur": blur, "spread": spread}
        if inset:
            entry["inset"] = True
        layers.append(entry)
    return layers


def border(text: str) -> dict:
    m = re.fullmatch(r"(\S+)\s+(solid|dashed|dotted|double)\s+(.+)", text)
    if not m:
        raise ValueError(f"not a border: {text!r}")
    return {"color": color(m.group(3)), "width": length(m.group(1)), "style": m.group(2)}


def duration(text: str) -> dict:
    m = re.fullmatch(r"(\d*\.?\d+)(ms|s)", text)
    if not m:
        raise ValueError(f"not a duration: {text!r}")
    return {"value": num(m.group(1)), "unit": m.group(2)}


def cubic_bezier(text: str) -> list:
    m = re.fullmatch(r"cubic-bezier\(([^)]*)\)", text)
    points = [num(p) for p in m.group(1).split(",")] if m else []
    if len(points) != 4:
        raise ValueError(f"not a cubic-bezier: {text!r}")
    return points


def font_family(text: str) -> list[str]:
    return [p.strip("'\"") for p in split_top(text)]


def em_length(text: str) -> dict:
    m = re.fullmatch(r"(\d*\.?\d+)em", text)
    if not m:
        raise ValueError(f"not an em length: {text!r}")
    return {"value": num(m.group(1)), "unit": "em"}


def number(text: str) -> int | float:
    if not re.fullmatch(r"-?\d*\.?\d+", text):
        raise ValueError(f"not a number: {text!r}")
    return num(text)


# First match wins. A token's group and DTCG type come from its name.
GROUPS: list[tuple[str, str, str, Callable[[str], object]]] = [
    (r"--text-(2xs|xs|sm|base|md|lg|xl|2xl|3xl|display)", "font-size", "dimension", length),
    (r"--leading-.+", "line-height", "number", number),
    (r"--measure-.+", "measure", "dimension", em_length),
    (r"--font-.+", "font-family", "fontFamily", font_family),
    (r"--space-.+", "space", "dimension", length),
    (r"--radius-.+", "radius", "dimension", length),
    (r"--motion-.+", "duration", "duration", duration),
    (r"--ease-.+", "easing", "cubicBezier", cubic_bezier),
    (r"--shadow-.+", "shadow", "shadow", shadow),
    (r"--z-.+", "z-index", "number", number),
    (r"--(sidebar-w|rail-w|topbar-h|panel-w|sheet-w|content-max)", "layout", "dimension", length),
    (r"--(control-h-(sm|md|lg)|row-h)", "size", "dimension", length),
    (r"--focus-ring", "focus", "border", border),
    (r"--.+", "color", "color", color),
]


def group_of(name: str) -> tuple[str, str, Callable[[str], object]]:
    for pattern, group, kind, parse in GROUPS:
        if re.fullmatch(pattern, name):
            return group, kind, parse
    raise ValueError(f"no group for {name}")


def build(css: str) -> tuple[dict, list[Rule]]:
    rules = parse_rules(css)
    themes = {theme: theme_tokens(rules, cls) for theme, cls in THEMES.items()}
    first_line = {}
    for rule in rules:
        for d in rule.decls:
            first_line.setdefault(d.name, d.line)
    names = sorted(themes["dark"], key=lambda n: first_line[n])
    if any(set(t) != set(names) for t in themes.values()):
        raise ValueError("a theme declares a token the dark default does not")

    doc: dict = {
        "$description": "Exported from tokens.css by export_tokens.py. Do not edit: change tokens.css, then rerun the script.",
        "$extensions": {
            "loomassist": {
                "source": SOURCE.relative_to(REPO).as_posix(),
                "generator": Path(__file__).resolve().relative_to(REPO).as_posix(),
                "themes": {t: f"body.{c}" if c else ":root" for t, c in THEMES.items()},
                "note": "$value is the dark theme. themes.<name> holds the raw, resolved and typed value on <body> in each theme.",
            }
        },
    }
    for name in names:
        group, kind, parse = group_of(name)
        per_theme = {}
        for theme, computed in themes.items():
            decl, resolved = computed[name]
            try:
                value = parse(resolved)
            except ValueError as error:
                raise ValueError(f"{name} in {theme}: {error}") from None
            entry: dict = {"raw": decl.raw}
            if resolved != decl.raw:
                entry["resolved"] = resolved
            entry.update({"value": value, "selector": decl.selector, "line": decl.line})
            per_theme[theme] = entry
        doc.setdefault(group, {})[name[2:]] = {
            "$type": kind,
            "$value": per_theme["dark"]["value"],
            "$extensions": {"loomassist": {"css": name, "themes": per_theme}},
        }
    return doc, rules


def render(value: object, level: int = 0) -> str:
    """JSON with one line per leaf object, so a token's value reads on one line."""
    def scalar(x: object) -> bool:
        return not isinstance(x, (dict, list))

    flat = json.dumps(value, ensure_ascii=False)
    children = value.values() if isinstance(value, dict) else value if isinstance(value, list) else []
    leaf = all(scalar(c) or (isinstance(c, list) and all(map(scalar, c))) for c in children)
    if scalar(value) or leaf or len(flat) <= 72:
        return flat
    pad, inner = "  " * level, "  " * (level + 1)
    if isinstance(value, list):
        return "[\n" + ",\n".join(inner + render(v, level + 1) for v in value) + "\n" + pad + "]"
    items = (inner + json.dumps(k, ensure_ascii=False) + ": " + render(v, level + 1) for k, v in value.items())
    return "{\n" + ",\n".join(items) + "\n" + pad + "}"


def summary(doc: dict, rules: list[Rule]) -> str:
    blocks = {r.decls[0].selector: len(r.decls) for r in rules if r.decls}
    lines = [f"  {selector:<20} {count:>3} declarations" for selector, count in blocks.items()]
    tokens = [t for g, ts in doc.items() if not g.startswith("$") for t in ts.values()]
    lines.append(f"  {'total':<20} {sum(blocks.values()):>3} declarations, {len(tokens)} tokens")
    for theme in THEMES:
        differs = sum(1 for t in tokens if t["$extensions"]["loomassist"]["themes"][theme]["value"] != t["$value"])
        lines.append(f"  {theme:<20} {differs:>3} tokens differ from dark")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--check", action="store_true", help="exit 1 when tokens.json does not match tokens.css")
    args = parser.parse_args()
    try:
        doc, rules = build(SOURCE.read_text(encoding="utf-8"))
    except ValueError as error:
        print(f"export_tokens: {error}", file=sys.stderr)
        return 2
    text = render(doc) + "\n"
    if args.check:
        if not OUT.is_file() or OUT.read_text(encoding="utf-8") != text:
            print(f"{OUT.relative_to(REPO).as_posix()} is stale: run {Path(__file__).name}", file=sys.stderr)
            return 1
        print(f"{OUT.relative_to(REPO).as_posix()} matches {SOURCE.relative_to(REPO).as_posix()}")
        return 0
    OUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {OUT.relative_to(REPO).as_posix()}\n{summary(doc, rules)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
