"""Downloads the ONNX speech models for RT_BACKEND=onnx into RT_MODEL_DIR (default ./models).

Source: k2-fsa/sherpa-onnx GitHub release assets (public; the same files work from any network that can reach github.com, so this also
works where Hugging Face is blocked). Licences: Kokoro-82M Apache-2.0, Whisper MIT, Silero VAD MIT. Sizes: ~1.2 GB download, ~1.4 GB on disk.

  python scripts/fetch_onnx_models.py [--dir models] [--skip-small]
Re-running skips files that are already complete. Each archive's size is checked against the server's Content-Length.
"""
import argparse
import pathlib
import subprocess
import sys
import tarfile
import urllib.request

BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download"
ITEMS = [
    ("tts-models/kokoro-multi-lang-v1_0.tar.bz2", "kokoro-multi-lang-v1_0/model.onnx"),
    ("asr-models/sherpa-onnx-whisper-base.tar.bz2", "sherpa-onnx-whisper-base/base-encoder.int8.onnx"),
    ("asr-models/sherpa-onnx-whisper-small.tar.bz2", "sherpa-onnx-whisper-small/small-encoder.int8.onnx"),
    ("asr-models/silero_vad.onnx", "silero_vad.onnx"),
]


def fetch(url: str, dest: pathlib.Path) -> None:
    req = urllib.request.Request(url, method="HEAD")
    want = int(urllib.request.urlopen(req, timeout=60).headers.get("Content-Length", "0"))
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url, timeout=120) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
    if want and tmp.stat().st_size != want:
        tmp.unlink(); sys.exit(f"incomplete download of {url} ({tmp.stat().st_size if tmp.exists() else 0} of {want} bytes)")
    tmp.replace(dest)


def main() -> None:
    ap = argparse.ArgumentParser(); ap.add_argument("--dir", default="models"); ap.add_argument("--skip-small", action="store_true")
    a = ap.parse_args()
    root = pathlib.Path(a.dir); root.mkdir(parents=True, exist_ok=True)
    for asset, marker in ITEMS:
        if a.skip_small and "small" in asset:
            continue
        if (root / marker).exists():
            print("have", marker); continue
        name = asset.split("/")[-1]
        print("downloading", name, "...", flush=True)
        fetch(f"{BASE}/{asset}", root / name)
        if name.endswith(".tar.bz2"):
            with tarfile.open(root / name) as t:
                t.extractall(root, filter="data")
            (root / name).unlink()
    print("done:", root.resolve())


if __name__ == "__main__":
    main()
