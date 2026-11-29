"""Assistant phrase bank (exported from the dataset grammar by voice-engine/scripts/export_phrases.py)."""
from __future__ import annotations

import json
import pathlib
import random

from .tmpl import expand, fill, tidy

_DATA = json.loads((pathlib.Path(__file__).parent / "data" / "phrases.json").read_text("utf-8"))
ASSIST: dict[str, dict[str, list[str]]] = _DATA["assist"]
SIMPLE: dict[str, list[str]] = _DATA["simple_explain"]
REDIRECT: dict[str, list[str]] = _DATA["redirect"]
RECRUIT: dict[str, list[str]] = _DATA["recruit_reply"]
PROFILES = ("hinglish", "hindi", "english", "roman_hindi")


def say(act: str, profile: str, rng: random.Random, **slots: str) -> str:
    """One rendering of `act` in `profile`. {{field}} placeholders are kept for render.fill_fields."""
    options = ASSIST[act].get(profile) or ASSIST[act]["hinglish"]
    lf = slots.pop("leave_field", None)
    if lf:   # "<<leave_field>>" names the result field of the leave type that was asked about
        options = [o.replace("<<leave_field>>", f"<<{lf}>>") for o in options]
    for _ in range(12):
        core = expand(rng.choice(options), rng)
        try:
            text, _used = fill(core, {k: str(v) for k, v in slots.items()})
        except KeyError:
            continue
        text = tidy(text)
        return text[:1].upper() + text[1:] if text[:1].isascii() else text
    raise KeyError(f"cannot render {act} with {sorted(slots)}")


def pick(table: dict[str, list[str]], profile: str, rng: random.Random) -> str:
    return tidy(expand(rng.choice(table.get(profile) or table["hinglish"]), rng))
