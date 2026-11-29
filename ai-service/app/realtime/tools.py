"""Tool schema checks. The AI service never runs HRMS tools: it asks the employee's browser (which holds their session) to,
and checks every request against schema/tools.json first, so an unknown tool, a stray argument, an employee id or SQL
can never leave this process."""
from __future__ import annotations

import json
import pathlib
import re

TOOLS: dict[str, dict] = json.loads((pathlib.Path(__file__).parent / "data" / "tools.json").read_text("utf-8"))["tools"]
DATE_OK = re.compile(r"^(today|tomorrow|day_after_tomorrow|yesterday|(next_)?(mon|tue|wed|thu|fri|sat|sun)|d:([1-9]|[12]\d|3[01]):([1-9]|1[0-2]))$")
FORBIDDEN = {"employee_id", "staff_id", "user_id", "emp_no", "sql", "query", "password", "token", "email", "phone"}


class ToolError(Exception):
    pass


def validate_call(name: str, args: dict) -> dict:
    spec = TOOLS.get(name)
    if spec is None:
        raise ToolError(f"unknown tool {name}")
    clean: dict = {}
    for k, v in args.items():
        if k.lower() in FORBIDDEN:
            raise ToolError("forbidden argument")
        p = spec["params"].get(k)
        if p is None:
            raise ToolError(f"unknown argument {k}")
        if p["type"] == "enum" and v not in p["values"]:
            raise ToolError(f"bad value for {k}")
        if p["type"] == "date" and not (isinstance(v, str) and DATE_OK.match(v)):
            raise ToolError(f"bad date for {k}")
        if p["type"] == "string" and not (isinstance(v, str) and len(v) <= 300):
            raise ToolError(f"bad text for {k}")
        if p["type"] == "bool" and not isinstance(v, bool):
            raise ToolError(f"bad flag for {k}")
        clean[k] = v
    for k, p in spec["params"].items():
        if p.get("required") and k not in clean and not (name == "get_my_attendance" and k == "date"):
            raise ToolError(f"missing {k}")
    if name == "get_my_attendance" and clean.get("period") == "date" and "date" not in clean:
        raise ToolError("missing date")
    return clean


def is_consequential(name: str) -> bool:
    return bool(TOOLS[name]["consequential"])
