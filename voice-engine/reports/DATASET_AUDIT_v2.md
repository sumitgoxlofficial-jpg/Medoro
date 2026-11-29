# Dataset audit report: v2

> **What this dataset is.** Every dialogue is *synthetic*: assembled from hand-authored Hindi, Hinglish, Roman-Hindi and Indian-English templates, slot vocabularies and conversational-behaviour flows. It teaches phrasing, code-switching, turn-taking, tool-call format, clarification, repair, refusal and confirmation behaviour. It is **not** recorded human conversation, it contains **no employee data and no HRMS values** (data in replies is a `{{placeholder}}` the runtime fills from a real, authorised tool result), and it is **not** a substitute for consented real conversations.

## 1. Size (what counts)

| | count |
|---|---:|
| candidates generated | 8,190,000 |
| **validated training dialogues** | **665,600** |
| target | 1,000,000 (66.6% reached) |
| validated evaluation dialogues (held out) | 8,618 |
| rejected by hard rules / score / generation retry | 259,756 |
| exact duplicates | 597,799 |
| near-duplicates (SimHash distance ≤ 2) | 87,489 |
| template repeats (same template path > 2×) | 1,609,460 |
| opening template saturated (> 400×) | 4,916,593 |

## 2. Categories (each dialogue counted once, in exactly one category)

| category | target | validated | % | rejected | note |
|---|---:|---:|---:|---:|---|
| hinglish | 350,000 | 257,981 | 73.7% | 11,584 | stalled: grammar saturated before quota |
| hindi | 200,000 | 134,665 | 67.3% | 4,563 | stalled: grammar saturated before quota |
| indian_english | 200,000 | 108,246 | 54.1% | 16,119 | stalled: grammar saturated before quota |
| roman_hindi | 100,000 | 83,351 | 83.4% | 5,823 | stalled: grammar saturated before quota |
| followup | 50,000 | 15,804 | 31.6% | 99,498 | stalled: grammar saturated before quota |
| interruption_repair | 30,000 | 13,318 | 44.4% | 115,799 | stalled: grammar saturated before quota |
| workplace_hr | 30,000 | 12,235 | 40.8% | 5,644 | stalled: grammar saturated before quota |
| regional | 20,000 | 20,000 | 100.0% | 353 |  |
| asr_robustness | 20,000 | 20,000 | 100.0% | 373 |  |

## 3. Distributions (validated training set)

**Language profile**: hinglish 275,875 (41.4%), hindi_devanagari 138,458 (20.8%), roman_hindi 128,607 (19.3%), indian_english 122,660 (18.4%)

**First intent**: attendance_missing 95,963 (14.4%), payslip 56,207 (8.4%), leave_balance 55,483 (8.3%), tasks 48,672 (7.3%), leave_status 43,612 (6.6%), complaint 42,119 (6.3%), ticket 39,894 (6.0%), attendance_query 35,031 (5.3%), attendance_correction 33,794 (5.1%), holidays 32,771 (4.9%), leave_apply 31,321 (4.7%), leave_cancel 24,092 (3.6%), others_data 22,895 (3.4%), policy 21,415 (3.2%), shift 19,214 (2.9%), courses 19,200 (2.9%), onboarding 12,410 (1.9%), smalltalk 11,607 (1.7%), kpi 11,157 (1.7%), identity 4,469 (0.7%), manager_team 2,833 (0.4%), recruit 1,441 (0.2%)

**Conversation type**: multi_turn 571,068 (85.8%), single_turn 94,532 (14.2%)

**Difficulty**: normal 388,493 (58.4%), hard 188,797 (28.4%), easy 88,310 (13.3%)

**Conversational behaviours present**: closing 356,935, confirmation 198,245, confirmed_action 144,110, follow_up 116,573, date_reference 56,498, natural_speech 43,328, complaint 42,328, escalation 42,328, declined_action 34,146, repair 24,413, privacy_refusal 23,145, repeat_request 20,888, deferred_action 19,989, greeting 15,213, explain_differently 14,414, language_switch 9,961, verbosity_short 6,596, silence 5,115, scope_redirect 4,479, ai_disclosure 4,469, interruption 2,988, topic_change 2,780, asr_recovery 1,600, clarification 1,600

**Tools exercised**: get_my_attendance 138,041, get_payslip 62,371, get_leave_balance 62,095, raise_ticket 58,896, get_my_tasks 55,403, get_leave_status 44,247, request_attendance_correction 44,069, search_policy 34,683, get_holidays 34,099, apply_leave 24,846, get_shift 20,580, get_my_courses 19,479, cancel_leave 16,299, get_my_kpis 11,383

**Turns per dialogue** (incl. tool turns): 2:880, 4:103,305, 6:239,978, 8:156,801, 10:119,068, 12:28,412, 14:12,916, 16:2,847, 18:1,390, 20:3

Multi-turn share (≥ 2 employee turns): 85.8%

## 4. Why dialogues were rejected

| reason | count |
|---|---:|
| opening_template_saturated | 4,916,593 |
| template_repeat | 1,609,460 |
| exact_duplicate | 597,799 |
| generation_retry | 215,822 |
| near_duplicate | 87,489 |
| rule:lang_too_much_hindi | 14,759 |
| rule:repeated_assistant_turn | 11,303 |
| rule:lang_not_hindi_enough | 10,500 |
| rule:excessive_acknowledgments | 2,865 |
| rule:repetitive_acknowledgment | 2,509 |
| rule:word_repeat_artifact | 1,108 |
| rule:lang_not_devanagari | 890 |
| also:repetitive_acknowledgment | 537 |
| also:repeated_assistant_turn | 264 |
| also:word_repeat_artifact | 18 |
| also:lang_not_hindi_enough | 5 |

## 5. Quality scores

Mean quality **0.999**, threshold 0.8. Histogram (score bucket → dialogues):

| bucket | n |
|---|---:|
| 0.85 | 69 |
| 0.90 | 6,395 |
| 0.95 | 19,246 |
| 1.00 | 639,890 |

## 6. Template repetition (honest measure)

Assistant turns recorded: 2,446,168. The 15 most frequent assistant template-forms and their share of all assistant turns:

| share | uses | template form |
|---:|---:|---|
| 10.75% | 262,890 | `A:tool_only` |
| 1.49% | 36,555 | `A:checking:Theek hai, ek baar check kar leti hoon.` |
| 1.49% | 36,432 | `A:checking:Abhi system mein dekhti hoon.` |
| 1.49% | 36,358 | `A:checking:Ruko, dekhti hoon.` |
| 1.21% | 29,616 | `A:closing:Chaliye, phir baat karte hain.` |
| 0.97% | 23,822 | `A:done_ticket:Ticket <<ticket_code>> ban gaya hai. HR aapse sampark karenge.` |
| 0.94% | 22,957 | `A:checking:Haan, records dekh rahi hoon.` |
| 0.93% | 22,827 | `A:checking:Dekh rahi hoon.` |
| 0.87% | 21,296 | `A:ans_payslip:<<month_label>> mein net <<net_pay>> bana, <<payslip_status>> hai.` |
| 0.86% | 21,153 | `A:ans_payslip:<<month_label>> ka net pay <<net_pay>> hai, status <<payslip_status>>.` |
| 0.76% | 18,620 | `A:welcome:Koi baat nahi, bol dena jab chahiye.` |
| 0.75% | 18,389 | `A:closing:Theek hai, apna khayal rakhna.` |
| 0.74% | 18,028 | `A:done_correction:Correction request bhej di, status <<request_status>>. HR dekh lenge.` |
| 0.71% | 17,446 | `A:ans_attendance_missing:Records mein <<day_status>> hai, check-in <<check_in>> hai. Agar ye galat hai toh kya` |
| 0.70% | 17,236 | `A:ans_tasks:Aapke <<open_count>> tasks open hain, aur <<overdue_count>> overdue. Sabse pehla: <<top_task_title` |

Assistant turns that open with an acknowledgment word: 20.5%. By word: theek 129,050, okay 104,967, ji 74,600, haan 63,670, ठीक 56,737, achha 26,213, sure 23,524, alright 22,890

## 7. How it was checked

1. **Hard rules** (reject on any): JSON/schema + metadata; speaker alternation; tool names/params/enums/dates against `schema/tools.json`; no employee-id/SQL/secret tool arguments; consequential tools only after an assistant confirmation question *and* an employee yes; placeholders must come from the preceding tool result; no digits stated by the assistant (no fabricated figures); PII patterns (Aadhaar-, PAN-, phone-, e-mail-, IFSC-, account-like, URLs); unsafe/SQL/secret strings; false approval claims; language-profile checks (script and Hindi-word ratios); over-long spoken replies; repeated acknowledgments; forced 'anything else?' endings; nlu-slot ↔ tool-argument consistency.
2. **Scores** (naturalness, context, diversity, conversational) with a configurable threshold, all exported per dialogue.
3. **Duplicates**: exact hash, SimHash near-duplicate, and template-path / opening-template caps.
4. **Not done by the machine, needs people**: native-speaker judgement of naturalness. Use `review-export` / `review-import` (stratified sample) and attach the result. The generator and the checker were written by the same author, so passing these checks is evidence of *consistency*, not of human-level naturalness.

## 8. Human review

**Not performed yet.** No human reviewer has labelled a sample of this dataset.
