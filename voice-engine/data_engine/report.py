"""Progress table and audit report, computed only from state.json and the shards (nothing is hand-written)."""
from __future__ import annotations

import json
from pathlib import Path


def _c(d: dict, k: str) -> int:
    return int(d.get(k, 0))


def status_table(s: dict) -> str:
    q = s["quotas"]
    tot_q = sum(q.values())
    acc = s["accepted_train"]
    dup = sum(_c(s["reasons"], k) for k in ("exact_duplicate",))
    near = _c(s["reasons"], "near_duplicate")
    tmpl = _c(s["reasons"], "template_repeat") + _c(s["reasons"], "opening_template_saturated")
    rej = s["rejected"]
    lines = [
        f"Medoro Indian conversational dataset {s['version']}  (format {s['format']}, synthetic grammar corpus)",
        f"  generated candidates : {s['generated']:>12,}",
        f"  validated (TRAIN)    : {acc:>12,}   of target {tot_q:,}  ({100 * acc / tot_q:.1f}%)",
        f"  validated (EVAL)     : {s['accepted_eval']:>12,}   held out, never trained on",
        f"  rejected (rules/score/retry): {rej:>7,}      exact duplicates: {dup:,}      near-duplicates: {near:,}      template repeats: {tmpl:,}",
        f"  mean quality score   : {s['score_sum'] / max(1, s['score_n']):.3f}   threshold {s['config']['quality_threshold']}",
        f"  training status      : {s['training_status']}      evaluation status: {s['evaluation_status']}",
        "",
        f"  {'category':<22}{'target':>10}{'validated':>11}{'%':>7}{'rejected':>10}  state",
    ]
    for c, n in q.items():
        b = s["by_category"][c]
        a = _c(b, "accepted")
        state = "done" if a >= n else ("STALLED short of quota (grammar saturated)" if _c(b, "stalled_short_of_quota") else "running" if not s["done"][c] else "done")
        lines.append(f"  {c:<22}{n:>10,}{a:>11,}{100 * a / n:>6.1f}%{_c(b, 'rejected'):>10,}  {state}")
    lines += ["", "  language profile: " + ", ".join(f"{k}={v:,}" for k, v in sorted(s["language_profile"].items(), key=lambda x: -x[1]))]
    return "\n".join(lines)


def _top(counter: dict, n: int = 12) -> list[tuple[str, int]]:
    return sorted(counter.items(), key=lambda x: -x[1])[:n]


def audit_report(s: dict, root: Path) -> str:
    acc = s["accepted_train"]
    q = s["quotas"]
    tot_q = sum(q.values())
    md = [f"# Dataset audit report: {s['version']}", "",
          "> **What this dataset is.** Every dialogue is *synthetic*: assembled from hand-authored Hindi, Hinglish, Roman-Hindi and Indian-English templates, "
          "slot vocabularies and conversational-behaviour flows. It teaches phrasing, code-switching, turn-taking, tool-call format, clarification, repair, "
          "refusal and confirmation behaviour. It is **not** recorded human conversation, it contains **no employee data and no HRMS values** (data in replies is a "
          "`{{placeholder}}` the runtime fills from a real, authorised tool result), and it is **not** a substitute for consented real conversations.", "",
          "## 1. Size (what counts)", "",
          f"| | count |", "|---|---:|",
          f"| candidates generated | {s['generated']:,} |",
          f"| **validated training dialogues** | **{acc:,}** |",
          f"| target | {tot_q:,} ({100 * acc / tot_q:.1f}% reached) |",
          f"| validated evaluation dialogues (held out) | {s['accepted_eval']:,} |",
          f"| rejected by hard rules / score / generation retry | {s['rejected']:,} |",
          f"| exact duplicates | {_c(s['reasons'], 'exact_duplicate'):,} |",
          f"| near-duplicates (SimHash distance ≤ {s['config']['near_distance']}) | {_c(s['reasons'], 'near_duplicate'):,} |",
          f"| template repeats (same template path > {s['config']['max_per_skeleton']}×) | {_c(s['reasons'], 'template_repeat'):,} |",
          f"| opening template saturated (> {s['config']['max_per_opening']}×) | {_c(s['reasons'], 'opening_template_saturated'):,} |", ""]
    md += ["## 2. Categories (each dialogue counted once, in exactly one category)", "", "| category | target | validated | % | rejected | note |", "|---|---:|---:|---:|---:|---|"]
    for c, n in q.items():
        b = s["by_category"][c]
        a = _c(b, "accepted")
        md.append(f"| {c} | {n:,} | {a:,} | {100 * a / n:.1f}% | {_c(b, 'rejected'):,} | {'stalled: grammar saturated before quota' if _c(b, 'stalled_short_of_quota') else ''} |")
    md += ["", "## 3. Distributions (validated training set)", ""]
    for key, title in (("language_profile", "Language profile"), ("intent", "First intent"), ("conversation_type", "Conversation type"), ("difficulty", "Difficulty")):
        md += [f"**{title}**: " + ", ".join(f"{k} {v:,} ({100 * v / max(1, acc):.1f}%)" for k, v in _top(s[key], 30)), ""]
    md += ["**Conversational behaviours present**: " + ", ".join(f"{k} {v:,}" for k, v in _top(s["behaviour"], 30)), "",
           "**Tools exercised**: " + ", ".join(f"{k} {v:,}" for k, v in _top(s["tools"], 20)), ""]
    turns = {int(k): v for k, v in s["turn_counts"].items()}
    multi = sum(v for k, v in s["conversation_type"].items() if k == "multi_turn")
    md += [f"**Turns per dialogue** (incl. tool turns): " + ", ".join(f"{k}:{v:,}" for k, v in sorted(turns.items())), "",
           f"Multi-turn share (≥ 2 employee turns): {100 * multi / max(1, acc):.1f}%", ""]
    md += ["## 4. Why dialogues were rejected", "", "| reason | count |", "|---|---:|"]
    for k, v in _top(s["reasons"], 40):
        md.append(f"| {k} | {v:,} |")
    md += ["", "## 5. Quality scores", "", f"Mean quality **{s['score_sum'] / max(1, s['score_n']):.3f}**, threshold {s['config']['quality_threshold']}. Histogram (score bucket → dialogues):", ""]
    md += ["| bucket | n |", "|---|---:|"] + [f"| {k} | {v:,} |" for k, v in sorted(s["score_hist"].items())]
    md += ["", "## 6. Template repetition (honest measure)", "",
           f"Assistant turns recorded: {s['assistant_turns']:,}. The 15 most frequent assistant template-forms and their share of all assistant turns:", "",
           "| share | uses | template form |", "|---:|---:|---|"]
    for k, v in _top(s["assistant_skeletons"], 15):
        md.append(f"| {100 * v / max(1, s['assistant_turns']):.2f}% | {v:,} | `{k[:110]}` |")
    tot_ack = sum(s["ack_starts"].values())
    md += ["", f"Assistant turns that open with an acknowledgment word: {100 * tot_ack / max(1, s['assistant_turns']):.1f}%. By word: " + ", ".join(f"{k} {v:,}" for k, v in _top(s["ack_starts"], 8)), ""]
    md += ["## 7. How it was checked", "",
           "1. **Hard rules** (reject on any): JSON/schema + metadata; speaker alternation; tool names/params/enums/dates against `schema/tools.json`; no employee-id/SQL/secret tool arguments; "
           "consequential tools only after an assistant confirmation question *and* an employee yes; placeholders must come from the preceding tool result; no digits stated by the assistant "
           "(no fabricated figures); PII patterns (Aadhaar-, PAN-, phone-, e-mail-, IFSC-, account-like, URLs); unsafe/SQL/secret strings; false approval claims; language-profile checks "
           "(script and Hindi-word ratios); over-long spoken replies; repeated acknowledgments; forced 'anything else?' endings; nlu-slot ↔ tool-argument consistency.",
           "2. **Scores** (naturalness, context, diversity, conversational) with a configurable threshold, all exported per dialogue.",
           "3. **Duplicates**: exact hash, SimHash near-duplicate, and template-path / opening-template caps.",
           "4. **Not done by the machine, needs people**: native-speaker judgement of naturalness. Use `review-export` / `review-import` (stratified sample) and attach the result. "
           "The generator and the checker were written by the same author, so passing these checks is evidence of *consistency*, not of human-level naturalness.", ""]
    hr = root / "human_review_result.json"
    md += ["## 8. Human review", "", ("Result: " + hr.read_text("utf-8")) if hr.exists() else "**Not performed yet.** No human reviewer has labelled a sample of this dataset.", ""]
    return "\n".join(md)
