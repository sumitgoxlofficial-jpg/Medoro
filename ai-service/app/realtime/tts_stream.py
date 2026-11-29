"""Sentence-level speech streaming.

A reply is cut into sentences; each is normalised and synthesised on its own and sent as soon as it is ready, so the first
words play while the rest is still being made, and a barge-in only throws away what hasn't played. The TTS backend is
the existing Kokoro `Voice` (app/tts.py, with the Hinglish normaliser in app/speech); a Fake backend is used in tests.
"""
from __future__ import annotations

import asyncio
import io
import re
import wave
from typing import Awaitable, Callable, Protocol

import numpy as np

RATE = 24_000
_SPLIT = re.compile(r"(?<=[.!?।])\s+")


def split_sentences(text: str, min_chars: int = 14) -> list[str]:
    parts = [p.strip() for p in _SPLIT.split(text.strip()) if p.strip()]
    out: list[str] = []
    for p in parts:
        if out and len(out[-1]) < min_chars:
            out[-1] = out[-1] + " " + p
        else:
            out.append(p)
    return out


class TTS(Protocol):
    async def synth(self, text: str, lang: str) -> bytes: ...   # PCM16LE mono @24 kHz


def wav_to_pcm(wav: bytes) -> tuple[bytes, int]:
    with wave.open(io.BytesIO(wav)) as w:
        return w.readframes(w.getnframes()), w.getframerate()


class KokoroTTS:
    """Adapter over main.py's cached, queued `_speak` (so the realtime path and /tts share one model and one queue)."""

    def __init__(self, speak: Callable[[str, str], Awaitable[bytes]]):
        self.speak = speak

    async def synth(self, text: str, lang: str) -> bytes:
        pcm, rate = wav_to_pcm(await self.speak(text, "hi" if lang in ("hindi", "hinglish", "roman_hindi") else "en"))
        if rate != RATE:
            a = np.frombuffer(pcm, "<i2").astype(np.float32)
            idx = np.linspace(0, len(a) - 1, int(len(a) * RATE / rate))
            pcm = np.interp(idx, np.arange(len(a)), a).astype("<i2").tobytes()
        return pcm


class FakeTTS:
    """Test double: a quiet tone whose length follows the text (about 55 ms per character)."""

    def __init__(self, ms_per_char: float = 55.0, delay: float = 0.0):
        self.ms, self.delay = ms_per_char, delay
        self.spoken: list[str] = []

    async def synth(self, text: str, lang: str) -> bytes:
        if self.delay:
            await asyncio.sleep(self.delay)
        self.spoken.append(text)
        n = int(RATE * self.ms * max(1, len(text)) / 1000)
        t = np.arange(n) / RATE
        return (np.sin(2 * np.pi * 220 * t) * 2000).astype("<i2").tobytes()
