"""Streaming speech recognition.

Faster-Whisper has no native streaming, so partial results are produced the standard way: while the employee is still
speaking, the audio so far is re-decoded every `partial_every_ms` and only the words two consecutive decodes agree on
(LocalAgreement-2) are shown as stable; the final decode runs once on the whole utterance when the endpointer closes it.
A decode that is still running is never queued behind (partials are dropped, not piled up), and everything shares one
model behind one lock so a CPU box is never asked to run two decodes at once.
"""
from __future__ import annotations

import asyncio
import os
import time
from typing import Protocol

import numpy as np

STT_PROMPT = "Haan ji, mera leave balance check karna. Kal ka attendance missing hai. Salary kab credit hogi? Casual leave kitni bachi hai?"


class ASR(Protocol):
    async def partial(self, pcm: bytes) -> str: ...
    async def final(self, pcm: bytes) -> tuple[str, str | None]: ...


def _f32(pcm: bytes) -> np.ndarray:
    return np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0


def common_prefix(a: list[str], b: list[str]) -> list[str]:
    out = []
    for x, y in zip(a, b):
        if x.lower().strip(",.?!।") != y.lower().strip(",.?!।"):
            break
        out.append(y)
    return out


class WhisperASR:
    def __init__(self, model: str | None = None, compute: str = "int8", threads: int = 2, language: str | None = None):
        self.model_name = model or os.environ.get("WHISPER_MODEL", "base")
        self.compute, self.threads = compute, threads
        self.language = language or (os.environ.get("WHISPER_LANGUAGE") or None)
        self._m = None
        self._lock = asyncio.Lock()
        self._prev: list[str] = []
        self.last_ms = 0

    def _model(self):
        if self._m is None:
            from faster_whisper import WhisperModel  # noqa: PLC0415 - optional, heavy

            self._m = WhisperModel(self.model_name, device="cpu", compute_type=self.compute, cpu_threads=self.threads, num_workers=1)
        return self._m

    def _decode(self, pcm: bytes) -> tuple[str, str | None]:
        t0 = time.perf_counter()
        segs, info = self._model().transcribe(_f32(pcm), language=self.language, beam_size=1, best_of=1, vad_filter=False,
                                              initial_prompt=STT_PROMPT, condition_on_previous_text=False, without_timestamps=True)
        text = " ".join(s.text.strip() for s in segs if s.no_speech_prob < 0.7).strip()
        self.last_ms = int((time.perf_counter() - t0) * 1000)
        return text, info.language

    async def partial(self, pcm: bytes) -> str:
        if self._lock.locked():
            return " ".join(self._prev)               # a decode is running: don't queue another
        async with self._lock:
            text, _ = await asyncio.to_thread(self._decode, pcm[-16000 * 2 * 8:])   # last 8 s only
        words = text.split()
        stable = common_prefix(self._prev, words)
        self._prev = words
        return " ".join(stable)

    async def final(self, pcm: bytes) -> tuple[str, str | None]:
        self._prev = []
        async with self._lock:
            return await asyncio.to_thread(self._decode, pcm)


class ScriptedASR:
    """Test double: returns queued transcripts (and a partial that is the first half of the next one)."""

    def __init__(self, lines: list[str] | None = None):
        self.lines = list(lines or [])
        self.delay = 0.0

    async def partial(self, pcm: bytes) -> str:
        return " ".join(self.lines[0].split()[: max(1, len(self.lines[0].split()) // 2)]) if self.lines else ""

    async def final(self, pcm: bytes) -> tuple[str, str | None]:
        if self.delay:
            await asyncio.sleep(self.delay)
        return (self.lines.pop(0) if self.lines else ""), None
