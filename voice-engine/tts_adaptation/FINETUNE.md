# Adapting a voice: what is realistic

**Not done in this repository.** Facts to plan with (verify against each project's current docs before committing time):

* **Kokoro-82M** (current voice, Apache-2.0): the authors do not publish a fine-tuning recipe or training code for the released
  model; the shipped voices are fixed style vectors. Today you can choose between `hf_alpha` and `hf_beta`, change speed/pauses, and improve
  pronunciation through the text normaliser and dictionary (cheap and effective for Hinglish). A new Kokoro voice is not something this repo can claim.
* **Piper / VITS** (offline, CPU-fast): single-speaker fine-tuning from an existing checkpoint is a documented path and needs roughly
  1–3 h of clean, consented, single-speaker audio + transcripts, and a GPU for several hours. Check the licence of every base
  checkpoint (some Hindi voices are non-commercial). `prep_speech.py` prepares the data; training itself is Piper's own tooling.
* **Large Indic models** (Indic Parler-TTS, IndicF5): better Hindi/Hinglish prosody, but GPU-class serving: not for the 8 GB CPU target.

Process that is safe: (1) record a consenting professional speaker under a written agreement (scope, duration, revocation) → `speech_inventory.yaml`;
(2) `prep_speech.py`; (3) fine-tune on a GPU; (4) `eval_tts.py` against the *same* test set for the old and new voice; (5) blind listening test
with ≥ 5 native listeners → `mos.py`; (6) ship only if intelligibility and MOS improve. Never clone a voice without that speaker's consent.
