"""Kokoro-82M text-to-speech on onnxruntime only (no PyTorch): ~0.2-0.5 GB resident instead of ~1.3 GB, which matters on 8 GB.

Pipeline: text -> Medoro speech normaliser (Hinglish -> Devanagari) -> espeak-ng phonemes (Hindi or English) -> Kokoro token ids
-> ONNX model with the voice's style vector -> PCM16 24 kHz.

Model files (the sherpa-onnx redistribution of hexgrad/Kokoro-82M v1.0, Apache-2.0; see scripts/fetch_onnx_models.py):
  model.onnx / model.int8.onnx, voices.bin (54 voices x 510 x 256 float32), tokens.txt.   Hindi female voices: hf_alpha (31), hf_beta (32).
"""
from __future__ import annotations

import asyncio
import re
import threading
from pathlib import Path

import numpy as np

HI_VOICES = {"hf_alpha": 31, "hf_beta": 32}
EN_VOICES = {"bf_emma": 21, "bf_isabella": 22, "af_heart": 3, "af_bella": 2}   # ids in sherpa's v1.0 voice table
MAX_TOKENS = 500
_SWITCH = re.compile(r"\((?:[a-z\-]+)\)")


class OnnxKokoro:
    name = "onnx-kokoro"

    def __init__(self, model_dir: str | Path, voice: str = "hf_alpha", en_voice: str = "bf_emma", int8: bool = False, threads: int = 2, speed: float = 0.95):
        import espeakng_loader  # noqa: PLC0415
        import onnxruntime as ort  # noqa: PLC0415
        from phonemizer.backend import EspeakBackend  # noqa: PLC0415
        from phonemizer.backend.espeak.wrapper import EspeakWrapper  # noqa: PLC0415

        d = Path(model_dir)
        EspeakWrapper.set_library(espeakng_loader.get_library_path())
        EspeakWrapper.set_data_path(espeakng_loader.get_data_path())
        so = ort.SessionOptions(); so.intra_op_num_threads = threads; so.inter_op_num_threads = 1
        self.sess = ort.InferenceSession(str(d / ("model.int8.onnx" if int8 and (d / "model.int8.onnx").exists() else "model.onnx")), sess_options=so, providers=["CPUExecutionProvider"])
        self.voices = np.fromfile(d / "voices.bin", dtype=np.float32).reshape(-1, 510, 256)
        self.vocab = {}
        for line in (d / "tokens.txt").read_text("utf-8").splitlines():
            if line.strip():
                ch, i = line.rsplit(" ", 1) if len(line) > 1 else (" ", line)
                self.vocab[ch if ch else " "] = int(i)
        self.hi = EspeakBackend("hi", preserve_punctuation=True, with_stress=True)
        self.en = EspeakBackend("en-us", preserve_punctuation=True, with_stress=True)
        self.voice, self.en_voice, self.speed = voice, en_voice, speed
        self.rate = 24_000
        self._lock = threading.Lock()                   # phonemizer/espeak is not thread safe

    def phonemes(self, text: str, lang: str) -> str:
        be = self.hi if lang != "en" else self.en
        with self._lock:
            ps = be.phonemize([text])[0]
        return re.sub(r"\s+", " ", _SWITCH.sub("", ps)).strip()

    def tokens(self, ps: str) -> list[int]:
        return [self.vocab[c] for c in ps if c in self.vocab][:MAX_TOKENS]

    def synth_sync(self, text: str, lang: str = "hi") -> bytes:
        """`text` should already be normalised (Devanagari for Hindi/Hinglish, English for English)."""
        ids = self.tokens(self.phonemes(text, lang))
        if not ids:
            return b""
        sid = (EN_VOICES.get(self.en_voice, 21) if lang == "en" else HI_VOICES.get(self.voice, 31))
        style = self.voices[sid][len(ids)][None, :]
        out = self.sess.run(None, {"tokens": np.array([[0, *ids, 0]], dtype=np.int64), "style": style.astype(np.float32), "speed": np.array([self.speed], dtype=np.float32)})[0]
        a = np.asarray(out).reshape(-1)
        a = a[: np.searchsorted(np.cumsum(np.abs(a) > 1e-3), 1) * 0 + len(a)]
        return (np.clip(a, -1, 1) * 32767).astype("<i2").tobytes()


class OnnxKokoroTTS:
    """TTS protocol adapter for the realtime session: normalise (Hinglish-aware), choose the language, synthesise off the event loop."""

    def __init__(self, engine: OnnxKokoro, normaliser):
        self.e, self.norm = engine, normaliser
        self._sem = asyncio.Semaphore(1)

    async def synth(self, text: str, lang: str) -> bytes:
        speech, detected = self.norm.to_speech(text, "en" if lang == "english" else "auto")
        async with self._sem:
            return await asyncio.to_thread(self.e.synth_sync, speech, "en" if detected == "en" else "hi")
