import json, math, pathlib, wave, sys
import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from tts_adaptation import eval_tts, inventory, mos, prep_speech


def test_error_rates():
    assert eval_tts.cer("नमस्ते Medoro", "नमस्ते medoro!") == 0
    assert 0 < eval_tts.wer("aapke paas chaar leave", "aapke paas char leave") <= 0.25
    assert eval_tts.wer("a b c d", "") == 1.0


def test_inventory_refuses_unverified_and_unlicensed():
    base = dict(id="x", source="s", license="CC-BY-4.0", license_verified=True, consent_basis="c", hours=2, speakers=1, language="hi", accent="a", audio_quality="q", transcription_quality="t", usage_restrictions="u", intended_use="i")
    p, u = inventory.check([base, {**base, "id": "y", "license_verified": False}, {**base, "id": "z", "license": "CC-BY-NC-4.0"}, {**base, "id": "w", "hours": ""}, {**base, "id": "v", "license": "OWN-CONSENTED"}])
    assert u == {"hours": 2.0, "speakers": 1, "entries": 1} and len(p) == 4
    real = inventory.yaml.safe_load(open(pathlib.Path(inventory.__file__).parent / "speech_inventory.yaml", encoding="utf-8"))["datasets"]
    assert inventory.check(real)[1]["entries"] == 0     # nothing in the shipped inventory is claimed usable


def _wav(path, secs=3.0, amp=0.3, sr=24000, noise=0.0):
    t = np.arange(int(secs * sr)) / sr
    x = amp * np.sin(2 * np.pi * 180 * t) * (np.sin(2 * np.pi * 3 * t) > -0.2) + noise * np.random.default_rng(0).normal(size=len(t))
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def test_prep_speech_needs_consent_and_flags_bad_clips(tmp_path, monkeypatch, capsys):
    src = tmp_path / "in"; src.mkdir()
    _wav(src / "good.wav"); (src / "good.txt").write_text("Aapke paas 4 casual leave bachi hain.", "utf-8")
    _wav(src / "loud.wav", amp=2.0); (src / "loud.txt").write_text("clipped", "utf-8")
    _wav(src / "notext.wav")
    monkeypatch.setattr(sys, "argv", ["p", "--in", str(src), "--out", str(tmp_path / "out"), "--consent", "nope.pdf", "--speaker-id", "s1"])
    try:
        prep_speech.main(); raise AssertionError("must refuse without consent")
    except SystemExit as e:
        assert "consent" in str(e)
    monkeypatch.setattr(sys, "argv", ["p", "--in", str(src), "--out", str(tmp_path / "out"), "--consent", "ref:CONSENT-001", "--speaker-id", "s1"])
    prep_speech.main()
    rep = json.loads((tmp_path / "out" / "report.json").read_text("utf-8"))
    assert rep["clips_ok"] == 1 and rep["clips_rejected"] == 2
    assert "चार" in (tmp_path / "out" / "metadata.csv").read_text("utf-8")


def test_mos_warns_with_few_listeners(tmp_path):
    f = tmp_path / "s.csv"
    f.write_text("clip,listener,naturalness_1to5,pronunciation_1to5,accent_indian_1to5,rhythm_prosody_1to5,pacing_1to5,notes\na.wav,L1,4,4,5,3,4,\nb.wav,L1,3,4,4,3,4,\n", "utf-8")
    r = mos.summarise(str(f))
    assert r["listeners"] == 1 and "warning" in r and r["naturalness_1to5"]["mean"] == 3.5
