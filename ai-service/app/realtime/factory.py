"""Chooses the speech backends for the realtime engine.

RT_BACKEND=onnx   torch-free: Whisper base+small (sherpa-onnx), Kokoro ONNX with espeak Hindi, Silero VAD. Needs RT_MODEL_DIR (see
                  scripts/fetch_onnx_models.py) and requirements-onnx.txt. ~1.0-1.5 GB resident, runs on an 8 GB CPU box.
RT_ASR=faster     with RT_BACKEND=onnx: use faster-whisper for recognition instead of sherpa's Whisper. RECOMMENDED for Hindi/Hinglish: measured here,
                  sherpa-onnx's Whisper drops characters when merging Hindi byte-level tokens (English is fine). Needs `pip install faster-whisper`
                  and the model from Hugging Face (reachable on a normal PC); WHISPER_MODEL=small (or medium) is a good CPU choice.
RT_BACKEND=torch  (default) the existing faster-whisper + Kokoro(PyTorch) service.
If the onnx backend is requested but a model file is missing, startup fails loudly (never silently falling back to a worse mode).
"""
from __future__ import annotations

import os
from pathlib import Path

REQUIRED = ["kokoro-multi-lang-v1_0/model.onnx", "kokoro-multi-lang-v1_0/voices.bin", "kokoro-multi-lang-v1_0/tokens.txt", "silero_vad.onnx"]
SHERPA_ASR = ["sherpa-onnx-whisper-base/base-encoder.int8.onnx", "sherpa-onnx-whisper-small/small-encoder.int8.onnx"]


def missing_models(root: str | Path, sherpa_asr: bool = True) -> list[str]:
    return [f for f in REQUIRED + (SHERPA_ASR if sherpa_asr else []) if not (Path(root) / f).exists()]


def build_onnx(model_dir: str | Path, threads: int = 2):
    """Returns (asr, tts, vad_factory)."""
    from ..speech import Normalizer  # noqa: PLC0415
    from .backends.onnx_kokoro import OnnxKokoro, OnnxKokoroTTS  # noqa: PLC0415
    from .backends.onnx_whisper import RoutedWhisperASR  # noqa: PLC0415
    from .vad import SileroVAD  # noqa: PLC0415

    d = Path(model_dir)
    faster = os.environ.get("RT_ASR", "sherpa").lower() in ("faster", "faster-whisper")
    m = missing_models(d, sherpa_asr=not faster)
    if m:
        raise RuntimeError("RT_BACKEND=onnx but model files are missing: " + ", ".join(m) + " (run scripts/fetch_onnx_models.py)")
    if faster:
        from .asr import WhisperASR  # noqa: PLC0415

        asr = WhisperASR(os.environ.get("WHISPER_MODEL", "small"), os.environ.get("WHISPER_COMPUTE", "int8"), threads, os.environ.get("WHISPER_LANGUAGE") or None)
    else:
        asr = RoutedWhisperASR(d / "sherpa-onnx-whisper-base", d / "sherpa-onnx-whisper-small", threads=threads)
    tts = OnnxKokoroTTS(OnnxKokoro(d / "kokoro-multi-lang-v1_0", voice=os.environ.get("KOKORO_VOICE", "hf_alpha"), threads=threads,
                                   speed=float(os.environ.get("TTS_SPEED", "0.95"))), Normalizer())
    return asr, tts, lambda: SileroVAD(str(d / "silero_vad.onnx"))
