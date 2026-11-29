"""Voice activity detection and endpointing.

SileroVAD (onnxruntime + silero_vad.onnx, MIT) when SILERO_VAD_PATH points at the model and onnxruntime is installed;
otherwise EnergyVAD, an adaptive-noise-floor detector that needs nothing. Both score 512-sample frames at 16 kHz.
`Endpointer` turns frame scores into speech_start / speech_end events with a pre-roll so the first syllable is kept.
"""
from __future__ import annotations

import os
from collections import deque
from dataclasses import dataclass

import numpy as np

FRAME = 512  # samples @16k = 32 ms
FRAME_MS = 32


class EnergyVAD:
    name = "energy"

    def __init__(self) -> None:
        self.floor = 0.003

    def prob(self, frame: np.ndarray) -> float:
        rms = float(np.sqrt(np.mean(frame.astype(np.float32) ** 2))) / 32768.0
        thr = max(0.012, self.floor * 3.5)
        if rms < thr:
            self.floor = 0.97 * self.floor + 0.03 * rms        # learn the room's noise only from non-speech
        return float(min(1.0, rms / (thr * 1.6)))

    def reset(self) -> None:
        pass


class SileroVAD:
    """Silero VAD (MIT) on onnxruntime. Handles both published interfaces: v5 (input/state/sr) and v4 (x/h/c, as redistributed by sherpa-onnx)."""
    name = "silero"

    def __init__(self, path: str) -> None:
        import onnxruntime as ort  # noqa: PLC0415 - optional

        so = ort.SessionOptions(); so.inter_op_num_threads = 1; so.intra_op_num_threads = 1
        self.s = ort.InferenceSession(path, sess_options=so, providers=["CPUExecutionProvider"])
        self.v4 = "h" in {i.name for i in self.s.get_inputs()}
        self.reset()

    def reset(self) -> None:
        if self.v4:
            self.h = np.zeros((2, 1, 64), dtype=np.float32); self.c = np.zeros((2, 1, 64), dtype=np.float32)
        else:
            self.state = np.zeros((2, 1, 128), dtype=np.float32)
            self.ctx = np.zeros((1, 64), dtype=np.float32)

    def prob(self, frame: np.ndarray) -> float:
        x = frame.astype(np.float32)[None] / 32768.0
        if self.v4:
            out, self.h, self.c = self.s.run(None, {"x": x, "h": self.h, "c": self.c})
            return float(out[0][0])
        x = np.concatenate([self.ctx, x], axis=1)
        out, self.state = self.s.run(None, {"input": x, "state": self.state, "sr": np.array(16000, dtype=np.int64)})
        self.ctx = x[:, -64:]
        return float(out[0][0])


def make_vad():
    p = os.environ.get("SILERO_VAD_PATH", "")
    if p and os.path.exists(p):
        try:
            return SileroVAD(p)
        except Exception:  # noqa: BLE001 - fall back, never fail the call
            pass
    return EnergyVAD()


@dataclass
class Event:
    kind: str                 # speech_start | speech_end | speech_continue
    audio: bytes = b""        # speech_end: the whole utterance (with pre-roll)
    ms: int = 0


class Endpointer:
    def __init__(self, vad, threshold=0.5, start_ms=96, end_silence_ms=650, min_speech_ms=250, preroll_ms=320, max_ms=15000):
        self.vad, self.th = vad, threshold
        self.start_n = max(1, start_ms // FRAME_MS)
        self.end_n = max(1, end_silence_ms // FRAME_MS)
        self.min_n = max(1, min_speech_ms // FRAME_MS)
        self.max_n = max_ms // FRAME_MS
        self.pre: deque[bytes] = deque(maxlen=max(1, preroll_ms // FRAME_MS))
        self.buf: list[bytes] = []
        self.active = False
        self.run = 0          # consecutive speech frames while idle
        self.quiet = 0        # consecutive non-speech frames while active
        self.n = 0            # frames since start

    @property
    def speech_ms(self) -> int:
        return self.n * FRAME_MS

    def feed(self, pcm: bytes) -> Event | None:
        """One 512-sample PCM16 frame."""
        p = self.vad.prob(np.frombuffer(pcm, dtype="<i2"))
        speech = p >= self.th
        if not self.active:
            self.pre.append(pcm)
            self.run = self.run + 1 if speech else 0
            if self.run >= self.start_n:
                self.active, self.quiet, self.n = True, 0, self.run
                self.buf = list(self.pre)
                return Event("speech_start")
            return None
        self.buf.append(pcm)
        self.n += 1
        self.quiet = 0 if speech else self.quiet + 1
        if self.quiet >= self.end_n or self.n >= self.max_n:
            audio = b"".join(self.buf)
            voiced = self.n - self.quiet
            self.reset()
            if voiced < self.min_n:
                return Event("speech_end", b"", 0)        # a click or cough: nothing to transcribe
            return Event("speech_end", audio, voiced * FRAME_MS)
        return Event("speech_continue")

    def snapshot(self) -> bytes:
        return b"".join(self.buf)

    def reset(self) -> None:
        self.active, self.run, self.quiet, self.n = False, 0, 0, 0
        self.buf = []
        self.pre.clear()
