#!/usr/bin/env python3
# Source: allandng/askillissue, commit a82fd19, plugins/ai-eng/skills/mcp-server/scripts/tool_lint.py. Copied unchanged below this line.
"""Lint an MCP server's tool list: what the spec requires, and what a model needs to use a tool well.

    mcp_probe.py --server "python server.py" list --out tools.json
    tool_lint.py tools.json

The input is the `tools/list` result ({"tools": [...]}) or a bare list of tools.

FAIL is a rule from the specification, or a schema a client cannot use.
WARN is a design problem: the server works, and a model will use it badly.

Standard library only. Python 3.11+.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

NAME = re.compile(r"^[A-Za-z0-9_.-]{1,128}$")
WRITES = re.compile(r"(^|[_.-])(create|add|insert|update|edit|set|write|save|move|rename|send|post|pay|charge|"
                    r"book|cancel|delete|remove|drop|purge|clear|reset|archive|merge|run|exec|execute)([_.-]|$)", re.I)
DESTROYS = re.compile(r"(^|[_.-])(delete|remove|drop|purge|clear|reset|cancel|overwrite)([_.-]|$)", re.I)
SECRET = re.compile(r"pass(word)?|secret|token|api[_-]?key|credential|ssn|card", re.I)
HINTS = ("readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint")


def style(name: str) -> str:
    if "_" in name:
        return "snake_case"
    if "-" in name:
        return "kebab-case"
    if "." in name:
        return "dotted"
    return "camelCase" if re.search(r"[a-z][A-Z]", name) else "lowercase"


def typed(schema: dict) -> bool:
    return any(key in schema for key in ("type", "enum", "const", "$ref", "anyOf", "oneOf", "allOf"))


def lint(tools: list, max_tools: int, min_description: int) -> tuple[list[str], list[str]]:
    fails, warns = [], []
    names: dict[str, int] = {}
    for index, tool in enumerate(tools):
        if not isinstance(tool, dict):
            fails.append(f"tool {index}: not an object")
            continue
        name = tool.get("name")
        label = name if isinstance(name, str) and name else f"tool {index}"
        if not isinstance(name, str) or not name:
            fails.append(f"{label}: no name")
        else:
            names[name] = names.get(name, 0) + 1
            if not NAME.match(name):
                fails.append(f"{label}: names are 1 to 128 characters from A-Z a-z 0-9 _ - .")

        description = " ".join(str(tool.get("description") or "").split())
        if not description:
            warns.append(f"{label}: no description. The description is the only thing a model has to decide when to call this")
        elif len(description) < min_description:
            warns.append(f"{label}: description is {len(description)} characters. Say what it does, when to use it, and what comes back")
        elif isinstance(name, str) and description.casefold().rstrip(".") == name.replace("_", " ").casefold():
            warns.append(f"{label}: the description only repeats the name")

        schema = tool.get("inputSchema")
        if not isinstance(schema, dict):
            fails.append(f"{label}: inputSchema must be a JSON Schema object")
            schema = {}
        elif schema.get("type") != "object":
            fails.append(f"{label}: inputSchema needs \"type\": \"object\" at the root")
        properties = schema.get("properties") if isinstance(schema.get("properties"), dict) else {}
        required = schema.get("required") if isinstance(schema.get("required"), list) else []
        for missing in [r for r in required if r not in properties]:
            fails.append(f"{label}: `{missing}` is required and is not in properties")
        if not properties and schema.get("additionalProperties") is not False and schema:
            warns.append(f"{label}: takes no arguments. Add \"additionalProperties\": false so stray arguments are rejected")
        headers: dict[str, str] = {}
        for prop, spec in properties.items():
            if not isinstance(spec, dict):
                fails.append(f"{label}.{prop}: the property schema must be an object")
                continue
            if not typed(spec):
                warns.append(f"{label}.{prop}: no type. The model will guess, and so will your validator")
            if not str(spec.get("description") or "").strip():
                warns.append(f"{label}.{prop}: no description. Give the format and one example value")
            if spec.get("type") == "object" and not spec.get("properties") and "additionalProperties" not in spec:
                warns.append(f"{label}.{prop}: a free-form object. List its fields, or take a string and say what it holds")
            header = spec.get("x-mcp-header")
            if header is not None:
                if not isinstance(header, str) or not re.fullmatch(r"[!#$%&'*+.^_`|~0-9A-Za-z-]+", header):
                    fails.append(f"{label}.{prop}: x-mcp-header must be a non-empty HTTP header token")
                elif header.casefold() in headers:
                    fails.append(f"{label}.{prop}: x-mcp-header {header!r} is also used by `{headers[header.casefold()]}`")
                else:
                    headers[header.casefold()] = prop
                if spec.get("type") not in ("string", "integer", "boolean"):
                    fails.append(f"{label}.{prop}: x-mcp-header is only for string, integer or boolean arguments")
                if SECRET.search(prop):
                    fails.append(f"{label}.{prop}: looks sensitive and is mirrored into an HTTP header that intermediaries can read")
        optional = [p for p in properties if p not in required]
        if len(properties) > 8:
            warns.append(f"{label}: {len(properties)} arguments. Models fill long argument lists badly: split the tool or group the arguments")
        elif len(optional) > 5:
            warns.append(f"{label}: {len(optional)} optional arguments. Each one is a decision the model makes on every call")

        output = tool.get("outputSchema")
        if output is not None and not isinstance(output, dict):
            fails.append(f"{label}: outputSchema must be a JSON Schema object")
        annotations = tool.get("annotations") if isinstance(tool.get("annotations"), dict) else {}
        for hint in HINTS:
            if hint in annotations and not isinstance(annotations[hint], bool):
                fails.append(f"{label}: annotations.{hint} must be true or false")
        if isinstance(name, str):
            if WRITES.search(name) and annotations.get("readOnlyHint") is True:
                warns.append(f"{label}: the name reads like a write and readOnlyHint is true. Confirm which is right")
            if WRITES.search(name) and not any(h in annotations for h in HINTS):
                warns.append(f"{label}: looks like it changes state and has no annotations. Set readOnlyHint, "
                             "destructiveHint and idempotentHint, and say in the description what it changes")
            if DESTROYS.search(name) and annotations.get("destructiveHint") is False:
                warns.append(f"{label}: the name says it removes something and destructiveHint is false")
            if not WRITES.search(name) and not annotations and re.search(r"^(get|list|search|find|read|fetch|query)", name, re.I):
                warns.append(f"{label}: looks read-only. Say so with readOnlyHint so clients need not confirm every call")

    for name, count in names.items():
        if count > 1:
            fails.append(f"{name}: {count} tools share this name")
    styles = {style(n) for n in names} - {"lowercase"}
    if len(styles) > 1:
        warns.append(f"tool names mix {', '.join(sorted(styles))}. Pick one")
    if len(tools) > max_tools:
        warns.append(f"{len(tools)} tools. Every tool's schema is in the model's context on every turn: merge, or split the server")
    seen: dict[str, str] = {}
    for tool in tools:
        if isinstance(tool, dict) and isinstance(tool.get("name"), str):
            key = " ".join(str(tool.get("description") or "").casefold().split())
            if len(key) >= 20 and key in seen:
                warns.append(f"{tool['name']} and {seen[key]} have the same description. The model cannot tell them apart")
            seen.setdefault(key, tool["name"])
    return fails, warns


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("tools", help="JSON file: a tools/list result, or a list of tools")
    parser.add_argument("--max-tools", type=int, default=25)
    parser.add_argument("--min-description", type=int, default=40)
    args = parser.parse_args()
    try:
        data = json.loads(Path(args.tools).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        sys.exit(f"cannot read {args.tools}: {error}")
    tools = data.get("tools") if isinstance(data, dict) else data
    if not isinstance(tools, list):
        sys.exit("expected {\"tools\": [...]} or a list")
    fails, warns = lint(tools, args.max_tools, args.min_description)
    for line in fails:
        print(f"FAIL  {line}")
    for line in warns:
        print(f"WARN  {line}")
    print(f"{len(tools)} tool(s), {len(fails)} failure(s), {len(warns)} warning(s)")
    print("Annotations are hints a client may ignore. They do not replace validating input and checking permission in the tool.")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
