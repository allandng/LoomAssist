#!/usr/bin/env python3
"""List the UI kit from the code: the rows components.md is annotated from.

    python components_inventory.py            # print the generated rows
    python components_inventory.py --local    # kit look-alikes outside components/ui
    python components_inventory.py --frames   # scrim and panel rules of every modal frame
    python components_inventory.py --raw      # native form tags inside and outside the kit
    python components_inventory.py --check    # exit 1 when components.md is stale

Reads components/ui/index.ts, follows each value export to its definition and
its props type, and reports string-literal unions as variants (`size` as
sizes) and boolean props as modifiers. Also lists the global `.loom-*`
classes in styles/primitives.css with how many source files use each.
A regex reader, not a TypeScript parser: an export it cannot follow is
printed as such, never skipped. Standard library only.
"""

from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
SRC = REPO / "frontend-ui/src/src"
UI = SRC / "components/ui"
RECORD = HERE / "components.md"


@dataclass(frozen=True)
class Prop:
    name: str
    type: str
    default: str | None


@dataclass(frozen=True)
class Export:
    name: str
    path: Path


def rel(path: Path) -> str:
    return path.relative_to(SRC).as_posix()


def strip_comments(text: str) -> str:
    return re.sub(r"/\*.*?\*/|//[^\n]*", "", text, flags=re.S)


def exports() -> list[Export]:
    found = []
    for names, module in re.findall(r"^export\s*\{([^}]*)\}\s*from\s*'([^']+)'", (UI / "index.ts").read_text(encoding="utf-8"), re.M):
        base = (UI / module).resolve()
        path = next(p for p in (base.with_suffix(".tsx"), base.with_suffix(".ts")) if p.is_file())
        found += [Export(n.strip(), path) for n in names.split(",") if n.strip()]
    return found


def balanced(text: str, start: int, open_ch: str, close_ch: str) -> str:
    """The text inside the bracket pair that opens at text[start]."""
    depth = 0
    for i in range(start, len(text)):
        depth += text[i] == open_ch
        depth -= text[i] == close_ch
        if depth == 0:
            return text[start + 1:i]
    raise ValueError("unbalanced")


def fields(body: str) -> list[tuple[str, str]]:
    out, depth, start = [], 0, 0
    body = body.replace("=>", "~~")
    for i, ch in enumerate(body + ";"):
        depth += ch in "{(<["
        depth -= ch in "})>]"
        if ch in ";\n" and depth == 0:
            part = body[start:i].strip().rstrip(",")
            start = i + 1
            if m := re.match(r"'?([\w-]+)'?\??\s*:\s*(.+)$", part, re.S):
                out.append((m.group(1), " ".join(m.group(2).split())))
    return out


def props_type(source: str, name: str) -> tuple[str, str] | None:
    """(props type text, destructured parameter list) for a component."""
    fwd = re.search(rf"export const {name} = forwardRef<[^,]+,\s*([\w<>]+)>\(function {name}\(\s*\{{", source)
    fn = re.search(rf"export function {name}(?:<[^>]*>)?\(\s*\{{", source)
    match = fwd or fn
    if not match:
        return None
    params = balanced(source, match.end() - 1, "{", "}")
    after = source[match.end() - 1 + len(params) + 2:].lstrip()
    if fwd:
        return fwd.group(1), params
    if not after.startswith(":"):
        return "", params
    after = after[1:].lstrip()
    if after.startswith("{"):
        return "{" + balanced(after, 0, "{", "}") + "}", params
    return re.match(r"[\w<>]+", after).group(0), params


def props_of(source: str, type_text: str) -> tuple[list[Prop], str]:
    """Fields of a props type and the native attributes it extends, if any."""
    if type_text.startswith("{"):
        body, extends = type_text[1:-1], ""
    else:
        ident = re.sub(r"<.*", "", type_text)
        m = re.search(rf"interface {ident}(?:<[^>]*>)?\s*(?:extends\s+([^{{]+))?\{{", source)
        if not m:
            return [], ""
        body, extends = balanced(source, m.end() - 1, "{", "}"), (m.group(1) or "").strip()
    return [Prop(n, t, None) for n, t in fields(body)], extends


def defaults(params: str) -> dict[str, str]:
    return {m.group(1): m.group(2).strip() for m in re.finditer(r"(\w+)\s*=\s*('[^']*'|[\w.]+)", params)}


def describe(export: Export) -> dict[str, str]:
    source = strip_comments(export.path.read_text(encoding="utf-8"))
    row = {"name": export.name, "path": rel(export.path), "variants": "", "sizes": "", "modifiers": "", "extends": ""}
    found = props_type(source, export.name)
    if found is None:
        kind = re.search(rf"export (const|function|let) {export.name}\b", source)
        row["variants"] = f"({kind.group(1) if kind else 'not found'}, not a component)"
        return row
    type_text, params = found
    props, extends = props_of(source, type_text) if type_text else ([], "")
    aliases = dict(re.findall(r"type (\w+) =\s*([^;]+);", source))
    given = defaults(params)
    variants, sizes, modifiers = [], [], []
    for prop in props:
        default = given.get(prop.name, "").strip("'") or None
        alts = [a.strip() for a in aliases.get(prop.type, prop.type).split("|")]
        if any(a.startswith("'") for a in alts) and all(re.fullmatch(r"'[^']+'|boolean", a) for a in alts):
            text = ", ".join("true" if a == "boolean" else a.strip("'") for a in alts) + (f" (default {default})" if default else "")
            (sizes if prop.name == "size" else variants).append(text if prop.name == "size" else f"{prop.name}: {text}")
        elif prop.name == "size":
            sizes.append(prop.type + (f" (default {default})" if default else ""))
        elif alts == ["boolean"]:
            modifiers.append(prop.name)
    row.update(variants="; ".join(variants), sizes="; ".join(sizes), modifiers=", ".join(modifiers), extends=extends)
    return row


# The specimen page renders every kit export once to show it. Counting it would add one
# file to every "Used in" and hide the exports that no screen renders.
LEFT_OUT_DIRS = {"test", "specimen"}


def is_app_file(p: Path) -> bool:
    return "__tests__" not in p.parts and ".test." not in p.name and not set(p.relative_to(SRC).parts[:1]) & LEFT_OUT_DIRS


def app_sources(suffixes: set[str]) -> dict[Path, str]:
    return {p: p.read_text(encoding="utf-8") for p in SRC.rglob("*") if p.suffix in suffixes and is_app_file(p)}


def used_in(export: Export, texts: dict[Path, str]) -> tuple[int, int]:
    """(files, uses) outside the defining file: JSX tags for components, calls or member reads otherwise."""
    code = {p: re.sub(r"/\*.*?\*/|(?<![:\w])//[^\n]*", "", t, flags=re.S) for p, t in texts.items() if p != export.path}
    if export.name[0].isupper() and export.name != "Icons":
        hits = [len(re.findall(rf"<{export.name}(?=[\s/>])", t)) for t in code.values()]
    else:
        hits = []
        for p, t in code.items():
            if p.name == "index.ts":
                continue
            names = [m for spec in re.findall(r"import\s*\{([^}]*)\}\s*from", t)
                     for m in re.findall(rf"\b{export.name}(?:\s+as\s+(\w+))?(?=\s*[,}}]|\s*$)", spec)]
            hits += [sum(len(re.findall(rf"\b{alias or export.name}[.(]", t)) for alias in names)]
    return sum(1 for h in hits if h), sum(hits)


def global_table() -> str:
    return "\n".join(f"| `.{name}` | {count} |" for name, count in global_classes())


def global_classes() -> list[tuple[str, int]]:
    css = (SRC / "styles/primitives.css").read_text(encoding="utf-8")
    names = sorted(set(re.findall(r"^\s*\.(loom-[\w-]+)", strip_comments(css), re.M)) | set(re.findall(r",\s*\.(loom-[\w-]+)", strip_comments(css))))
    texts = [t for p, t in app_sources({".ts", ".tsx", ".css"}).items() if p.name != "primitives.css"]
    return [(n, sum(1 for t in texts if re.search(rf"(?<![\w-]){n}(?![\w-])", t))) for n in names]


# Kit family -> words that name it inside a class or component name.
FAMILIES = {
    "button": {"btn", "button", "buttons", "cta"},
    "chip / badge / pill": {"chip", "chips", "badge", "badges", "pill", "pills", "tag", "tags"},
    "field / input": {"input", "inputs", "field", "fields", "select", "textarea"},
    "switch / checkbox": {"switch", "toggle", "checkbox"},
    "tabs / segmented": {"tab", "tabs", "segment", "segmented", "seg"},
    "kbd": {"kbd"},
    "avatar": {"avatar"},
    "card / tile": {"card", "cards", "tile", "tiles"},
    "empty state": {"empty"},
    "menu / popover": {"menu", "popover", "dropdown"},
    "dialog / modal / sheet": {"dialog", "modal", "sheet", "backdrop", "overlay", "scrim"},
    "toast": {"toast", "toaster"},
    "spinner / skeleton": {"spinner", "skeleton", "shimmer", "loader"},
    "tooltip": {"tooltip"},
}


def words(name: str) -> set[str]:
    return {w.lower() for w in re.findall(r"[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])", name)}


def family(name: str) -> str | None:
    found = words(name)
    return next((f for f, ws in FAMILIES.items() if found & ws), None)


def local_lookalikes() -> str:
    """Components and module classes outside components/ui named for a kit family."""
    by_family: dict[str, dict[str, list[str]]] = {f: {} for f in FAMILIES}
    for path in sorted(SRC.rglob("*")):
        if UI in path.parents or not is_app_file(path):
            continue
        if path.name.endswith(".module.css"):
            css = strip_comments(path.read_text(encoding="utf-8"))
            for cls in sorted(set(re.findall(r"\.([A-Za-z_][\w-]*)", "".join(re.findall(r"([^{}]+)\{", css))))):
                if f := family(cls):
                    by_family[f].setdefault(rel(path), []).append("." + cls)
        elif path.suffix == ".tsx":
            for name in re.findall(r"(?:function|const)\s+([A-Z]\w*)\s*[=(<]", path.read_text(encoding="utf-8")):
                if re.search("[a-z]", name) and (f := family(name)):
                    by_family[f].setdefault(rel(path), []).append(name + "()")
    lines = ["| Family | Files | Names | Where |", "|---|---|---|---|"]
    for f, files in by_family.items():
        where = "<br>".join(f"{p}: {', '.join(names)}" for p, names in files.items())
        lines.append(f"| {f} | {len(files)} | {sum(map(len, files.values()))} | {where or '-'} |")
    return "\n".join(lines)


FRAME_MODULES = [
    "components/modals/ModalShell.module.css", "components/ui/Dialog.module.css",
    "components/calendar/ScopeDialog.module.css", "components/settings/DisconnectDialog.module.css",
    "components/shell/JumpToDate.module.css", "components/shell/ShortcutSheet.module.css",
    "components/CommandPalette.module.css", "components/inbox/InboxPanel.module.css",
]
FRAME_CLASSES = r"backdrop|scrim|sheetScrim|sheetRoot|panel|dialog|sheet"
FRAME_PROPS = r"background|border-radius|box-shadow|z-index|width|animation|backdrop-filter"


def frames() -> str:
    """Scrim and panel rules of every module that draws a modal frame."""
    lines = ["| Module | Selector | Declarations |", "|---|---|---|"]
    for name in FRAME_MODULES:
        css = strip_comments((SRC / name).read_text(encoding="utf-8"))
        for selector, body in re.findall(r"([^{}@]+)\{([^{}]*)\}", css):
            selector = " ".join(selector.split())
            if not re.fullmatch(rf"\.(?:{FRAME_CLASSES})", selector):
                continue
            decls = [" ".join(d.split()) for d in body.split(";") if re.match(rf"\s*(?:{FRAME_PROPS})\s*:", d)]
            lines.append(f"| {name} | `{selector}` | {'; '.join(decls) or '-'} |")
    return "\n".join(lines)


def raw_elements() -> str:
    """Native form tags in app .tsx files, inside and outside components/ui."""
    texts = {p: re.sub(r"/\*.*?\*/|(?<![:\w])//[^\n]*", "", t, flags=re.S) for p, t in app_sources({".tsx"}).items()}
    lines = ["| Element | Total | Files | Inside components/ui | Outside: tags in files |", "|---|---|---|---|---|"]
    for tag in ("button", "input", "select", "textarea"):
        counts = {p: n for p, t in texts.items() if (n := len(re.findall(rf"<{tag}(?=[\s>])", t)))}
        inside = sum(n for p, n in counts.items() if UI in p.parents)
        outside = {p: n for p, n in counts.items() if UI not in p.parents}
        lines.append(f"| `<{tag}>` | {sum(counts.values())} | {len(counts)} | {inside} | {sum(outside.values())} in {len(outside)} |")
    return "\n".join(lines)


def report() -> str:
    texts = app_sources({".ts", ".tsx"})
    lines = ["| Component | Path | Variants | Sizes | Boolean props | Extends | Files using it (uses) |", "|---|---|---|---|---|---|---|"]
    for export in exports():
        r = describe(export)
        files, uses = used_in(export, texts)
        cells = [f"`{r['name']}`", r["path"], r["variants"], r["sizes"], r["modifiers"], r["extends"], f"{files} ({uses})"]
        lines.append("| " + " | ".join((c or "-").replace("|", "\\|") for c in cells) + " |")
    lines += ["", "| Global class | Files using it |", "|---|---|"]
    lines.append(global_table())
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--check", action="store_true", help="exit 1 when components.md has no row for an export")
    parser.add_argument("--local", action="store_true", help="list look-alikes of kit families outside components/ui")
    parser.add_argument("--frames", action="store_true", help="print the scrim and panel rules of every modal frame")
    parser.add_argument("--raw", action="store_true", help="count native button, input, select and textarea tags")
    args = parser.parse_args()
    for flag, fn in ((args.local, local_lookalikes), (args.frames, frames), (args.raw, raw_elements)):
        if flag:
            print(fn())
            return 0
    if not args.check:
        print(report())
        return 0
    record = RECORD.read_text(encoding="utf-8") if RECORD.is_file() else ""
    rows = dict(re.findall(r"^\|\s*`(\w+)`.*\|\s*(\d+ \(\d+\))\s*\|$", record, re.M))
    texts = app_sources({".ts", ".tsx"})
    problems = []
    for export in exports():
        files, uses = used_in(export, texts)
        if export.name not in rows:
            problems.append(f"no row for {export.name}")
        elif rows[export.name] != f"{files} ({uses})":
            problems.append(f"{export.name} is used in {files} ({uses}), the record says {rows[export.name]}")
    for title, table in (("global classes", global_table()),
                         ("look-alike scan", local_lookalikes()), ("raw elements", raw_elements())):
        if table not in record:
            problems.append(f"the {title} table is stale")
    if problems:
        print("components.md is stale:\n  " + "\n  ".join(problems), file=sys.stderr)
        return 1
    print(f"components.md lists all {len(exports())} exports of components/ui/index.ts and its tables are current")
    return 0


if __name__ == "__main__":
    sys.exit(main())
