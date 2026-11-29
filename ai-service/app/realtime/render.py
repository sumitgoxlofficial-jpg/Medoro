"""Fills {{field}} placeholders in an assistant reply from an authorised tool result, and never from anywhere else."""
from __future__ import annotations

import re

FIELD = re.compile(r"\{\{([a-z_]+)\}\}")


class MissingField(Exception):
    def __init__(self, fields: list[str]):
        super().__init__(", ".join(fields))
        self.fields = fields


def indian_grouping(n: int) -> str:
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        parts = []
        while len(head) > 2:
            parts.insert(0, head[-2:])
            head = head[:-2]
        if head:
            parts.insert(0, head)
        s = ",".join(parts) + "," + tail
    return ("-" if n < 0 else "") + s


def fmt(field: str, v) -> str:
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, (int, float)):
        if field in ("net_pay",):
            return "₹" + indian_grouping(int(round(v)))
        if isinstance(v, float) and v == int(v):
            v = int(v)
        return str(v)
    return str(v)


def fill_fields(text: str, result: dict | None) -> str:
    """Raises MissingField if the reply names a field the tool did not return (the caller then says 'not available')."""
    names = FIELD.findall(text)
    if not names:
        return text
    result = result or {}
    missing = [n for n in names if n not in result or result[n] in (None, "")]
    if missing:
        raise MissingField(sorted(set(missing)))
    return FIELD.sub(lambda m: fmt(m.group(1), result[m.group(1)]), text)
