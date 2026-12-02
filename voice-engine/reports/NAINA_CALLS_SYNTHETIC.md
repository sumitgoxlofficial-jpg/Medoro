# Synthetic Naina call transcripts (1,000,000)

**These are synthetic, not real conversations.** No employee was recorded and no real HR data is involved. Each record is a made-up employee (a name, a day of 2026, an hour, a way of speaking, sometimes a passing mood) saying what one of the project's 1,060 labelled scenarios says, lightly varied; Naina's replies are whatever the real conversation engine (`src/staff/hrms/ai-hr`) answers. Every record is marked `"synthetic": true` and scored with the same checks as the scenario library, so the data doubles as a stress test.

## What was generated (seed 20261202)
| | |
|---|---:|
| distinct conversations | **1,000,000** (14,961 exact repeats skipped) |
| passing every quality check | **99.64%** |
| distinct opening lines Naina said | 139,222 |
| distinct lines Naina said in total | 260,998 |
| time to generate | 410 s (about 2,400 a second) |

Pass rate by kind of call: `manual` 100%, `absent` 100%, `overtime` 100%, `late` 99.4%, `missing_checkout` 97.8%. A passing mood said before the answer (for example "Aaj bahut stress hai, 11 baje tak") passes 97.6%, against 99.7% without it.
Failed checks (3,787 records): intent 2,324, repeated question 292, language match 237, left-at time 634, callback time 201, next question 99. These are the remaining weak spots of the rules engine and a to-do list for it.

The most repeated line Naina says is a closing line used 16,337 times in a million calls. That is the limit of a rules engine with a fixed set of phrasings: variety here is by recombination (greeting x identity x reason x question, per person and day), not by real human variety.

## What it found and fixed (see the commit)
The first 20,000 passed at 98.33%. The data showed: her re-ask asked two questions, an English empathy line failed the project's "not robotic" check, and fillers ("Arre, nahi ji") or a feeling before an answer hid the answer from her. All fixed; the 1,060-scenario library stays at 100%.

## What this data is and is not for
- Good for: regression and stress tests of the conversation engine, checking wording rules at scale, and as a seed for a labelled evaluation set.
- Not for: claiming Naina has learned from real conversations, or training a model to sound human. Real conversations would need employees' consent (the voice-engine `ingest` command takes consented data through the same gates).

## Regenerate
```bash
pnpm tsx scripts/ai-hr/synthetic-calls.ts --count 1000000 --seed 20261202 --out /tmp/naina-calls.jsonl \
  --report voice-engine/reports/naina_calls_synthetic_report.json --sample voice-engine/reports/naina_calls_synthetic_sample.jsonl --sample-size 3000
```
About 900 MB, 7 minutes. The full file is not in git; `naina_calls_synthetic_sample.jsonl` holds 3,000 of the conversations, and `naina_calls_synthetic_report.json` the statistics. Each line is one JSON record: `{id, synthetic, scenario, category, reason, persona{name}, call{date, time, part}, aug, turns[{who, text}], outcome, pass, failed[]}`.
