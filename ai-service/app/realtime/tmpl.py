"""A tiny template language for composing natural variation.

    {a|b|c}      pick one (nest freely; an empty branch makes it optional: {please |})
    <slot>       a slot, rendered by the caller (date, leave type, month ...)
    <<field>>    a tool result field the *runtime* fills in; written to the data as {{field}}

Templates are parsed once and cached. `expand` returns the text and the slot names used, so the generator can
record what was said without parsing the sentence again.
"""
from __future__ import annotations

import random
import re
from functools import lru_cache

_SLOT = re.compile(r"<(?!<)([a-z_]+)>")
_FIELD = re.compile(r"<<([a-z_]+)>>")


def _parse(s: str, i: int = 0, stop: str = "") -> tuple[list, int]:
    """Returns (nodes, next_index). A node is a str or a list of alternatives (each alternative is a nodes list)."""
    nodes: list = []
    buf: list[str] = []
    while i < len(s):
        c = s[i]
        if c in stop:
            break
        if c == "{" :
            if buf:
                nodes.append("".join(buf)); buf = []
            alts: list[list] = []
            i += 1
            while True:
                alt, i = _parse(s, i, "|}")
                alts.append(alt)
                if i >= len(s):
                    raise ValueError(f"unclosed {{ in template: {s!r}")
                if s[i] == "}":
                    i += 1
                    break
                i += 1  # skip |
            nodes.append(alts)
            continue
        buf.append(c)
        i += 1
    if buf:
        nodes.append("".join(buf))
    return nodes, i


@lru_cache(maxsize=None)
def compile_template(s: str) -> list:
    nodes, i = _parse(s)
    if i != len(s):
        raise ValueError(f"unbalanced template: {s!r}")
    return nodes


def _walk(nodes: list, rng: random.Random, out: list[str]) -> None:
    for n in nodes:
        if isinstance(n, str):
            out.append(n)
        else:
            _walk(n[rng.randrange(len(n))], rng, out)


def expand(template: str, rng: random.Random) -> str:
    out: list[str] = []
    _walk(compile_template(template), rng, out)
    return "".join(out)


def fill(text: str, slots: dict[str, str]) -> tuple[str, list[str]]:
    """Substitutes <slot> values and rewrites <<field>> to {{field}}. Returns (text, slot names used)."""
    used: list[str] = []

    def sub(m: re.Match) -> str:
        k = m.group(1)
        used.append(k)
        return slots[k]

    text = _FIELD.sub(lambda m: "{{" + m.group(1) + "}}", text)
    text = _SLOT.sub(sub, text)
    return re.sub(r"\s+", " ", text).strip(), used


def tidy(text: str) -> str:
    """Spacing and punctuation clean-up after random composition (double spaces, space before punctuation, ', ,')."""
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\s+([,.?!।])", r"\1", text)
    text = re.sub(r"([,.?!।])(?:\s*[,])+", r"\1", text)
    text = re.sub(r",\s*([.?!।])", r"\1", text)
    text = re.sub(r"^[,\s]+", "", text)
    return text.strip()
