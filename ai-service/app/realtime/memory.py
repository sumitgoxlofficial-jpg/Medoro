"""Bounded conversational memory.

Keeps only what the next turn can need: the current topic (so "aur sick leave?" works), a half-filled request, a pending
confirmation, the last answer (for "ek baar phir"), a few retrieved facts, and the last N turns. Older turns are folded
into a one-line summary; the whole history is never replayed to a model. Nothing here is persisted: it dies with the
session, and no audio is ever kept.
"""
from __future__ import annotations

import time
from collections import deque
from dataclasses import dataclass, field

from .nlu import Ctx


@dataclass
class Topic:
    intent: str
    slots: dict = field(default_factory=dict)
    surfaces: dict = field(default_factory=dict)
    tool: str = ""
    args: dict = field(default_factory=dict)
    answer_act: str = ""


@dataclass
class Pending:
    """An action waiting for its missing details or for a yes."""
    intent: str
    tool: str
    args: dict = field(default_factory=dict)
    surfaces: dict = field(default_factory=dict)
    confirm_act: str = ""
    confirm_slots: dict = field(default_factory=dict)
    done_act: str = ""


class Memory:
    def __init__(self, max_turns: int = 8, name: str = ""):
        self.name = name
        self.lang = "hinglish"
        self.lang_pinned = False
        self.verbosity = "normal"
        self.topic: Topic | None = None
        self.awaiting: str | None = None
        self.pending_intent: str | None = None
        self.collect: dict = {}          # slots gathered so far for a multi-step request
        self.pending: Pending | None = None
        self.last_answer: tuple[str, str] | None = None   # (act, text actually spoken)
        self.facts: dict[str, dict] = {}                  # tool name -> last result (authorised data of THIS session only)
        self.turns: deque[tuple[str, str]] = deque(maxlen=max_turns)
        self.summary = ""
        self.asked: set[str] = set()
        self.created = time.time()

    # ── conversation log
    def add(self, who: str, text: str) -> None:
        if len(self.turns) == self.turns.maxlen:
            old_who, old_text = self.turns[0]
            self.summary = (self.summary + f" {old_who[0]}:{old_text[:40]}")[-240:]
        self.turns.append((who, text))

    def ctx(self, speaking: bool = False) -> Ctx:
        return Ctx(intent=self.topic.intent if self.topic else None, slots=dict(self.topic.slots) if self.topic else {},
                   awaiting="confirm" if self.pending and self.pending.confirm_act and self.awaiting == "confirm" else self.awaiting,
                   pending_intent=self.pending_intent, assistant_speaking=speaking)

    def clear_pending(self) -> None:
        self.awaiting = None
        self.pending_intent = None
        self.collect = {}
        self.pending = None
        self.asked.clear()

    def prompt_context(self) -> str:
        """The compact context a local model gets (never the whole history)."""
        t = self.topic
        parts = [f"language={self.lang}", f"verbosity={self.verbosity}"]
        if t:
            parts.append(f"topic={t.intent} {t.slots}")
        if self.summary:
            parts.append("earlier:" + self.summary)
        return "; ".join(parts)
