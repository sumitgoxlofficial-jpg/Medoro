# Dataset audit report: v1

> **What this dataset is.** Every dialogue is *synthetic*: assembled from hand-authored Hindi, Hinglish, Roman-Hindi and Indian-English templates, slot vocabularies and conversational-behaviour flows. It teaches phrasing, code-switching, turn-taking, tool-call format, clarification, repair, refusal and confirmation behaviour. It is **not** recorded human conversation, it contains **no employee data and no HRMS values** (data in replies is a `{{placeholder}}` the runtime fills from a real, authorised tool result), and it is **not** a substitute for consented real conversations.

## 1. Size (what counts)

| | count |
|---|---:|
| candidates generated | 6,860,000 |
| **validated training dialogues** | **573,200** |
| target | 1,000,000 (57.3% reached) |
| validated evaluation dialogues (held out) | 7,612 |
| rejected by hard rules / score / generation retry | 202,212 |
| exact duplicates | 519,748 |
| near-duplicates (SimHash distance ≤ 2) | 84,549 |
| template repeats (same template path > 2×) | 1,471,910 |
| opening template saturated (> 400×) | 3,958,311 |

## 2. Categories (each dialogue counted once, in exactly one category)

| category | target | validated | % | rejected | note |
|---|---:|---:|---:|---:|---|
| hinglish | 350,000 | 243,606 | 69.6% | 3,714 | stalled: grammar saturated before quota |
| hindi | 200,000 | 122,051 | 61.0% | 1,794 | stalled: grammar saturated before quota |
| indian_english | 200,000 | 93,195 | 46.6% | 7,057 | stalled: grammar saturated before quota |
| roman_hindi | 100,000 | 80,532 | 80.5% | 4,826 | stalled: grammar saturated before quota |
| followup | 50,000 | 10,369 | 20.7% | 66,672 | stalled: grammar saturated before quota |
| interruption_repair | 30,000 | 11,443 | 38.1% | 112,501 | stalled: grammar saturated before quota |
| workplace_hr | 30,000 | 10,311 | 34.4% | 4,948 | stalled: grammar saturated before quota |
| regional | 20,000 | 55 | 0.3% | 336 | stalled: grammar saturated before quota |
| asr_robustness | 20,000 | 1,638 | 8.2% | 364 | stalled: grammar saturated before quota |

## 3. Distributions (validated training set)

**Language profile**: hinglish 245,927 (42.9%), hindi_devanagari 123,728 (21.6%), roman_hindi 108,424 (18.9%), indian_english 95,121 (16.6%)

**First intent**: attendance_missing 85,085 (14.8%), payslip 47,878 (8.4%), leave_balance 43,184 (7.5%), leave_status 41,557 (7.2%), complaint 41,104 (7.2%), ticket 38,104 (6.6%), tasks 37,394 (6.5%), attendance_correction 31,772 (5.5%), attendance_query 26,648 (4.6%), holidays 24,924 (4.3%), leave_apply 23,223 (4.1%), leave_cancel 22,913 (4.0%), others_data 22,115 (3.9%), courses 18,467 (3.2%), shift 14,523 (2.5%), policy 14,217 (2.5%), onboarding 12,038 (2.1%), kpi 10,457 (1.8%), smalltalk 10,451 (1.8%), identity 3,697 (0.6%), manager_team 2,305 (0.4%), recruit 1,144 (0.2%)

**Conversation type**: multi_turn 513,342 (89.6%), single_turn 59,858 (10.4%)

**Difficulty**: normal 346,078 (60.4%), hard 171,028 (29.8%), easy 56,094 (9.8%)

**Conversational behaviours present**: closing 323,245, confirmation 182,516, confirmed_action 131,810, follow_up 100,812, date_reference 51,896, complaint 41,295, escalation 41,295, natural_speech 37,287, declined_action 32,034, repair 22,525, privacy_refusal 22,337, repeat_request 19,314, deferred_action 18,672, explain_differently 13,504, greeting 12,017, language_switch 9,086, verbosity_short 6,031, silence 4,599, ai_disclosure 3,697, scope_redirect 3,648, interruption 2,359, topic_change 2,186, asr_recovery 1,600, clarification 1,600

**Tools exercised**: get_my_attendance 118,417, raise_ticket 56,667, get_payslip 53,745, get_leave_balance 49,607, get_my_tasks 43,648, get_leave_status 42,139, request_attendance_correction 41,312, search_policy 27,026, get_holidays 26,082, get_my_courses 18,721, apply_leave 18,477, get_shift 15,643, cancel_leave 15,354, get_my_kpis 10,655

**Turns per dialogue** (incl. tool turns): 2:452, 4:67,318, 6:217,121, 8:140,764, 10:110,238, 12:24,216, 14:10,537, 16:1,847, 18:703, 20:4

Multi-turn share (≥ 2 employee turns): 89.6%

## 4. Why dialogues were rejected

| reason | count |
|---|---:|
| opening_template_saturated | 3,958,311 |
| template_repeat | 1,471,910 |
| exact_duplicate | 519,748 |
| generation_retry | 165,068 |
| near_duplicate | 84,549 |
| rule:repeated_assistant_turn | 10,743 |
| rule:lang_too_much_hindi | 9,922 |
| rule:lang_not_hindi_enough | 9,237 |
| rule:excessive_acknowledgments | 3,514 |
| rule:repetitive_acknowledgment | 2,254 |
| rule:lang_not_devanagari | 765 |
| rule:word_repeat_artifact | 709 |
| also:repetitive_acknowledgment | 690 |
| also:repeated_assistant_turn | 270 |
| also:word_repeat_artifact | 13 |
| also:lang_not_hindi_enough | 4 |

## 5. Quality scores

Mean quality **0.999**, threshold 0.8. Histogram (score bucket → dialogues):

| bucket | n |
|---|---:|
| 0.85 | 60 |
| 0.90 | 6,362 |
| 0.95 | 17,076 |
| 1.00 | 549,702 |

## 6. Template repetition (honest measure)

Assistant turns recorded: 2,140,895. The 15 most frequent assistant template-forms and their share of all assistant turns:

| share | uses | template form |
|---:|---:|---|
| 10.64% | 227,828 | `A:tool_only` |
| 1.77% | 37,876 | `A:checking:Dekh rahi hoon.` |
| 1.75% | 37,361 | `A:ans_payslip:<<month_label>> ka net pay <<net_pay>> hai, status <<payslip_status>>.` |
| 1.17% | 25,060 | `A:closing:Ji, zaroorat ho toh bol dijiye.` |
| 1.16% | 24,739 | `A:closing:Ji, aapka din achha rahe.` |
| 1.13% | 24,110 | `A:ans_tasks:Aapke <<open_count>> tasks open hain, aur <<overdue_count>> overdue. Sabse pehla: <<top_task_title` |
| 1.11% | 23,689 | `A:ans_payslip:<<month_label>> ki payslip: net <<net_pay>>, paid on <<paid_on>>.` |
| 1.06% | 22,784 | `A:done_ticket:Ticket <<ticket_code>> ban gaya hai. HR aapse sampark karenge.` |
| 0.93% | 19,896 | `A:ans_attendance_month:<<present_days>> din present, <<late_days>> din late aur <<absent_days>> din absent rah` |
| 0.91% | 19,376 | `A:welcome:Ji, kabhi bhi.` |
| 0.81% | 17,336 | `A:checking:Ek second, dekhti hoon.` |
| 0.81% | 17,300 | `A:done_correction:Correction request bhej di, status <<request_status>>. HR dekh lenge.` |
| 0.80% | 17,217 | `A:checking:Ek minute, dekhti hoon.` |
| 0.80% | 17,153 | `A:checking:Ek second, check karti hoon.` |
| 0.80% | 17,090 | `A:checking:Ek minute, check karti hoon.` |

Assistant turns that open with an acknowledgment word: 21.5%. By word: okay 104,902, ji 100,843, theek 77,010, haan 57,565, ठीक 39,252, achha 33,859, sure 32,557, alright 14,906

## 7. How it was checked

1. **Hard rules** (reject on any): JSON/schema + metadata; speaker alternation; tool names/params/enums/dates against `schema/tools.json`; no employee-id/SQL/secret tool arguments; consequential tools only after an assistant confirmation question *and* an employee yes; placeholders must come from the preceding tool result; no digits stated by the assistant (no fabricated figures); PII patterns (Aadhaar-, PAN-, phone-, e-mail-, IFSC-, account-like, URLs); unsafe/SQL/secret strings; false approval claims; language-profile checks (script and Hindi-word ratios); over-long spoken replies; repeated acknowledgments; forced 'anything else?' endings; nlu-slot ↔ tool-argument consistency.
2. **Scores** (naturalness, context, diversity, conversational) with a configurable threshold, all exported per dialogue.
3. **Duplicates**: exact hash, SimHash near-duplicate, and template-path / opening-template caps.
4. **Not done by the machine, needs people**: native-speaker judgement of naturalness. Use `review-export` / `review-import` (stratified sample) and attach the result. The generator and the checker were written by the same author, so passing these checks is evidence of *consistency*, not of human-level naturalness.

## 8. Human review

**Not performed yet.** No human reviewer has labelled a sample of this dataset.
