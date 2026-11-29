"""Validates a folder of consented recordings (name.wav + name.txt) and writes an LJSpeech-style metadata.csv and a report.

  python -m tts_adaptation.prep_speech --in recordings/speaker1 --out prepared/speaker1 --consent consent/speaker1.pdf --speaker-id s1

Refuses to run without a consent reference. Per clip: duration, sample rate, clipping, loudness (RMS dBFS), silence share, transcript
presence. Clips that fail are listed in the report, not silently dropped. Transcripts are kept verbatim AND normalised with the Medoro
Hinglish normaliser (ai-service/app/speech) so a training pipeline can use whichever its text frontend expects.
"""
import argparse
import csv
import json
import math
import pathlib
import sys
import wave

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]


def analyse(path: pathlib.Path) -> dict:
    with wave.open(str(path)) as w:
        sr, n, ch, sw = w.getframerate(), w.getnframes(), w.getnchannels(), w.getsampwidth()
        raw = w.readframes(n)
    if sw != 2:
        return {"ok": False, "why": f"{8 * sw}-bit audio (need 16-bit PCM)"}
    x = np.frombuffer(raw, "<i2").astype(np.float32) / 32768.0
    if ch > 1:
        x = x.reshape(-1, ch).mean(1)
    dur = len(x) / sr
    rms = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
    win = max(1, sr // 50)
    frames = x[: len(x) // win * win].reshape(-1, win)
    fr = np.sqrt((frames ** 2).mean(1))
    silence = float((fr < 0.01).mean())
    return {"ok": True, "sr": sr, "dur": round(dur, 2), "rms_db": round(20 * math.log10(rms), 1), "clip_pct": round(float((np.abs(x) > 0.999).mean() * 100), 3), "silence": round(silence, 2),
            "noise_floor_db": round(20 * math.log10(float(np.percentile(fr, 10)) + 1e-9), 1)}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", required=True); ap.add_argument("--out", required=True); ap.add_argument("--consent", required=True, help="reference to the signed consent")
    ap.add_argument("--speaker-id", required=True); ap.add_argument("--min-sr", type=int, default=22050)
    a = ap.parse_args()
    if not pathlib.Path(a.consent).exists() and not a.consent.startswith(("ref:", "http")):
        sys.exit("refusing to continue: --consent must be an existing file or 'ref:<document id>'")
    sys.path.insert(0, str(ROOT / "ai-service"))
    from app.speech import Normalizer  # noqa: PLC0415
    norm = Normalizer()
    src, out = pathlib.Path(a.src), pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    good, bad, hours = [], [], 0.0
    for wav in sorted(src.glob("*.wav")):
        txt = wav.with_suffix(".txt")
        if not txt.exists():
            bad.append((wav.name, "no transcript")); continue
        m = analyse(wav)
        if not m["ok"]:
            bad.append((wav.name, m["why"])); continue
        why = []
        if m["sr"] < a.min_sr: why.append(f"sample rate {m['sr']} < {a.min_sr}")
        if not 1.0 <= m["dur"] <= 20.0: why.append(f"duration {m['dur']} s outside 1-20 s")
        if m["clip_pct"] > 0.05: why.append(f"clipping {m['clip_pct']}%")
        if m["noise_floor_db"] > -50: why.append(f"noise floor {m['noise_floor_db']} dBFS")
        if m["silence"] > 0.5: why.append(f"{int(m['silence'] * 100)}% silence")
        if why: bad.append((wav.name, "; ".join(why))); continue
        text = txt.read_text("utf-8").strip()
        good.append((wav.name, text, norm.to_speech(text)[0], m)); hours += m["dur"] / 3600
    with open(out / "metadata.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, delimiter="|")
        for name, text, spoken, m in good: w.writerow([name[:-4], text, spoken, a.speaker_id])
    rep = {"speaker_id": a.speaker_id, "consent": a.consent, "clips_ok": len(good), "clips_rejected": len(bad), "hours_ok": round(hours, 3), "rejected": bad,
           "note": "A single-speaker VITS/Piper fine-tune needs roughly 1-3 h of clean speech; training a new voice from scratch needs far more. This count is what you actually have."}
    (out / "report.json").write_text(json.dumps(rep, ensure_ascii=False, indent=1), "utf-8")
    print(json.dumps({k: v for k, v in rep.items() if k != "rejected"}, indent=1), f"\nrejected: {len(bad)} (see report.json)")


if __name__ == "__main__":
    main()
