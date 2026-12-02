"""Realtime engine settings (environment variables, all optional)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field


def _f(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


@dataclass
class Settings:
    # concurrency and limits (8 GB CPU box: one live call, a second one only if it fits)
    max_sessions: int = field(default_factory=lambda: int(_f("RT_MAX_SESSIONS", 2)))
    max_session_s: int = field(default_factory=lambda: int(_f("RT_MAX_SESSION_S", 1800)))
    idle_close_s: int = field(default_factory=lambda: int(_f("RT_IDLE_CLOSE_S", 300)))
    silence_checkin_s: float = field(default_factory=lambda: _f("RT_SILENCE_CHECKIN_S", 25))
    load_profile: bool = field(default_factory=lambda: _f("RT_LOAD_PROFILE", 1) >= 1)   # at call start, fetch the caller's work basics (role, manager, shift...) so she knows who she is talking to
    open_hello: bool = field(default_factory=lambda: _f("RT_OPEN_HELLO", 1) >= 1)      # she speaks first, like picking up the phone; 0 = wait silently
    ticket_ttl_s: int = field(default_factory=lambda: int(_f("RT_TICKET_TTL_S", 90)))
    max_utterance_s: float = field(default_factory=lambda: _f("RT_MAX_UTTERANCE_S", 15))
    # endpointing / barge-in
    vad_threshold: float = field(default_factory=lambda: _f("RT_VAD_THRESHOLD", 0.5))
    speech_start_ms: int = field(default_factory=lambda: int(_f("RT_SPEECH_START_MS", 96)))
    end_silence_ms: int = field(default_factory=lambda: int(_f("RT_END_SILENCE_MS", 650)))
    min_speech_ms: int = field(default_factory=lambda: int(_f("RT_MIN_SPEECH_MS", 250)))
    barge_in_ms: int = field(default_factory=lambda: int(_f("RT_BARGE_IN_MS", 160)))
    preroll_ms: int = field(default_factory=lambda: int(_f("RT_PREROLL_MS", 320)))
    partial_every_ms: int = field(default_factory=lambda: int(_f("RT_PARTIAL_EVERY_MS", 800)))
    # memory
    memory_turns: int = field(default_factory=lambda: int(_f("RT_MEMORY_TURNS", 8)))
    # model backends: "rules" (default) or "ollama" for open-ended replies (the rules still handle every HRMS action)
    brain: str = field(default_factory=lambda: os.environ.get("RT_BRAIN", "rules").strip().lower())
    llm_model: str = field(default_factory=lambda: os.environ.get("RT_LLM_MODEL", os.environ.get("OLLAMA_MODEL", "medoro-hr")))
    ollama_url: str = field(default_factory=lambda: os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/"))
    tool_timeout_s: float = field(default_factory=lambda: _f("RT_TOOL_TIMEOUT_S", 8))
    sample_rate_in: int = 16_000
    sample_rate_out: int = 24_000
