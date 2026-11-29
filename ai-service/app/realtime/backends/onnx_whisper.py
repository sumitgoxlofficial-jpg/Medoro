"""Whisper (multilingual) speech recognition on onnxruntime through sherpa-onnx: no PyTorch, CPU, int8 weights.

Same ASR protocol as asr.WhisperASR (partial/final), so the realtime session does not care which one is plugged in.
sherpa-onnx's Whisper has no `initial_prompt`, so Roman-script Hinglish is not nudged: Hindi usually comes back in Devanagari and
English in Latin; the NLU handles both scripts.
"""
from __future__ import annotations

import asyncio
import time
from pathlib import Path

import numpy as np

from .. import asr as base


class OnnxWhisperASR:
    name = "onnx-whisper"

    def __init__(self, model_dir: str | Path, size: str = "base", language: str = "", threads: int = 2, int8: bool = True):
        import sherpa_onnx  # noqa: PLC0415

        d = Path(model_dir)
        suf = ".int8.onnx" if int8 else ".onnx"
        self.rec = sherpa_onnx.OfflineRecognizer.from_whisper(
            encoder=str(d / f"{size}-encoder{suf}"), decoder=str(d / f"{size}-decoder{suf}"), tokens=str(d / f"{size}-tokens.txt"),
            language=language, task="transcribe", num_threads=threads, decoding_method="greedy_search")
        self._lock = asyncio.Lock()
        self._prev: list[str] = []
        self.last_ms = 0

    def _decode(self, pcm: bytes) -> str:
        t0 = time.perf_counter()
        a = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
        s = self.rec.create_stream()
        s.accept_waveform(16000, a)
        self.rec.decode_stream(s)
        self.last_ms = int((time.perf_counter() - t0) * 1000)
        return s.result.text.strip()

    async def partial(self, pcm: bytes) -> str:
        if self._lock.locked():
            return " ".join(self._prev)
        async with self._lock:
            text = await asyncio.to_thread(self._decode, pcm[-16000 * 2 * 8:])
        words = text.split()
        stable = base.common_prefix(self._prev, words)
        self._prev = words
        return " ".join(stable)

    async def final(self, pcm: bytes) -> tuple[str, str | None]:
        self._prev = []
        async with self._lock:
            return await asyncio.to_thread(self._decode, pcm), None
