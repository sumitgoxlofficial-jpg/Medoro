"""Validates the speech-data inventory (speech_inventory.yaml).

A dataset may be used for training only if it states its licence, the basis for using the voices (consent), the amount of audio,
speakers, language, accent, audio quality, transcript quality and any usage restriction, and the licence permits the intended use.
Entries with `license_verified: false` are reported as UNVERIFIED and are never counted as usable.

  python -m tts_adaptation.inventory tts_adaptation/speech_inventory.yaml
"""
import sys

import yaml

REQUIRED = ["id", "source", "license", "license_verified", "consent_basis", "hours", "speakers", "language", "accent", "audio_quality", "transcription_quality", "usage_restrictions", "intended_use"]
ALLOWED_LICENSES = {"CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "Apache-2.0", "MIT", "OWN-CONSENTED"}


def check(entries: list[dict]) -> tuple[list[str], dict]:
    problems, usable = [], {"hours": 0.0, "speakers": 0, "entries": 0}
    for e in entries:
        missing = [k for k in REQUIRED if e.get(k) in (None, "")]
        if missing:
            problems.append(f"{e.get('id', '?')}: missing {', '.join(missing)}"); continue
        if e["license"] not in ALLOWED_LICENSES:
            problems.append(f"{e['id']}: licence {e['license']} is not in the commercial-use allowlist {sorted(ALLOWED_LICENSES)}"); continue
        if e["license"] == "OWN-CONSENTED" and not e.get("consent_record"):
            problems.append(f"{e['id']}: OWN-CONSENTED needs consent_record (path or reference to the signed consent)"); continue
        if not e["license_verified"]:
            problems.append(f"{e['id']}: UNVERIFIED licence, not counted until a person checks it at the source"); continue
        usable["hours"] += float(e["hours"]); usable["speakers"] += int(e["speakers"]); usable["entries"] += 1
    return problems, usable


if __name__ == "__main__":
    data = yaml.safe_load(open(sys.argv[1], encoding="utf-8"))["datasets"]
    problems, usable = check(data)
    print("\n".join(problems) or "no problems")
    print("usable for training:", usable)
