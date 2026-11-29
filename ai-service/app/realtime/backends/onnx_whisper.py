"""Whisper (multilingual) speech recognition on onnxruntime through sherpa-onnx: no PyTorch, CPU, int8 weights.

KNOWN LIMIT (measured, see voice-engine/reports/E2E_REAL_MODELS.md): sherpa-onnx 2.0.3 drops characters when it merges Hindi byte-level tokens, so Hindi/Hinglish
text comes back incomplete. English is exact. For Hindi use RT_ASR=faster (faster-whisper).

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


class RoutedWhisperASR(OnnxWhisperASR):
    """Per-utterance language routing (measured need: Whisper-base writes Hindi as Urdu/Roman script, and forcing Hindi ruins English).

      1. a fast model (base) decodes with automatic language detection;
      2. English -> keep that text (measured: exact round trip);
      3. anything else (Hindi, Urdu-labelled Hindi, mixed) -> decode again with the larger model forced to Hindi (Devanagari).
    Memory: base int8 (~0.15 GB) + small int8 (~0.35 GB). Hinglish said in Roman script comes back in Devanagari; the NLU reads both.
    """
    name = "onnx-whisper-routed"

    def __init__(self, base_dir, hindi_dir, threads: int = 2, hindi_size: str = "small"):
        super().__init__(base_dir, size="base", language="", threads=threads)
        import sherpa_onnx  # noqa: PLC0415

        d = Path(hindi_dir)
        self.hi = sherpa_onnx.OfflineRecognizer.from_whisper(
            encoder=str(d / f"{hindi_size}-encoder.int8.onnx"), decoder=str(d / f"{hindi_size}-decoder.int8.onnx"), tokens=str(d / f"{hindi_size}-tokens.txt"),
            language="hi", task="transcribe", num_threads=threads, decoding_method="greedy_search")
        self.last_lang = ""

    def _decode(self, pcm: bytes) -> str:
        t0 = time.perf_counter()
        a = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
        s = self.rec.create_stream(); s.accept_waveform(16000, a); self.rec.decode_stream(s)
        lang = (getattr(s.result, "lang", "") or "").strip("<|>").lower()
        text = s.result.text.strip()
        if lang != "en" or not text:
            s2 = self.hi.create_stream(); s2.accept_waveform(16000, a); self.hi.decode_stream(s2)
            text = s2.result.text.strip() or text
        self.last_lang = lang
        self.last_ms = int((time.perf_counter() - t0) * 1000)
        return text
