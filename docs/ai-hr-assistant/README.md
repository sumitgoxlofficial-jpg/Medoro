# Medoro AI HR Assistant

An AI assistant inside the Medoro HRMS that notices attendance exceptions (late, absent, missing check-out) and
overtime requests, talks to the employee in Hinglish, Hindi or English (text, or turn-based voice with Kokoro-82M's female Hindi
voice from a self-hosted AI service), records a validated outcome, and hands decisions and escalations to HR.

Naina introduces herself as the employee's **HR, manager and team lead in one**. Beyond attendance she:

- **runs a morning stand-up** (team lead): `standup.afterMin` minutes after check-in (20 by default), once a day, she
  asks for today's plan and any blocker; the plan goes to the reporting manager;
- **follows up on overdue tasks** (manager): from `taskFollowup.at` (11:30 by default), once a day per person, she asks
  about their most overdue open task (High priority first). If they say it's done she asks "shall I mark it done?" and
  only marks it done after a yes; otherwise she records a finish date ("kal tak", "Friday tak", "2 din mein"). The
  task's assigner and the manager are told; no date given becomes a follow-up for the manager;
- **tells the manager** when someone is running late or won't come in, with the reason and expected time (`tellManager`);
- **answers "mere tasks kya hain?"** in a chat the employee starts, from their own open tasks only.

Decisions stay with people: Naina never approves leave, overtime, attendance corrections or pay, and never changes a
task's due date; she records what was said and tells the person who decides.

Naina also:

- **asks why someone is late**: after the arrival time, if no reason was given, she asks once and records the reason
  (a known category, or the employee's own words);
- **calls people who are offline**: checked in, shift running, but no HRMS page open for `rules.offline.afterMin`
  minutes (30 by default; a break taken in the HRMS doesn't count). Once a day per person;
- **takes work updates**: once a day at `workUpdate.at` (16:00 by default) for everyone checked in, or on request from
  HR (one person or everyone checked in) or the reporting manager (AI HR Assistant → Overview → Ask for a work update).
  She asks what they worked on and whether anything is blocking them; the update goes to their manager (and whoever
  asked), a blocker becomes an open follow-up;
- **emails a missed call**: when a ring goes unanswered, the employee gets one email per call ("Naina from HR called
  you. Please call her back") linking to Chats → Naina. Opening Naina the same day restarts the missed conversation, if
  it's still needed. Switch off with `missedCallEmail` in Settings; needs email set up on the server.

| Document | What it covers |
|---|---|
| [../../voice-engine/README.md](../../voice-engine/README.md) | **Live hands-free voice** (barge-in, streaming), the Indian conversational data engine, training and voice-evaluation tooling, and an honest status of each |
| [MASTER-ARCHITECTURE.md](MASTER-ARCHITECTURE.md) | **Start here.** Components, voice pipeline (Kokoro-82M), API contracts, HR brain, resource plan |
| [KOKORO-TTS-SETUP.md](KOKORO-TTS-SETUP.md) | Installing and configuring Naina's self-hosted voice; choosing hf_alpha / hf_beta |
| [HINGLISH-PRONUNCIATION.md](HINGLISH-PRONUNCIATION.md) | Display text vs speech text, numbers/dates/IDs, the 796-term dictionary, override file |
| [HR-CONVERSATION-SCENARIOS.md](HR-CONVERSATION-SCENARIOS.md) | The 1,060-scenario library, format, coverage of the brief's 45 categories |
| [SECURITY.md](SECURITY.md) | Access control, privacy (DPDP), AI host hardening, **licence verification** |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Voice, app and conversation problems |
| [TEST-REPORT.md](TEST-REPORT.md) | What was tested, measured RAM/CPU/latency, what wasn't |
| [AUDIT.md](AUDIT.md) | Phase 1 repository and HRMS audit, requirement classification |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Components, data model, why rules lead and the model assists, security and privacy |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Infrastructure status, install, environment variables, restart, rollback, monitoring, troubleshooting |
| [HANDOVER.md](HANDOVER.md) | The 32-point delivery report with evidence and per-feature status |
| [SCENARIO_REPORT.md](SCENARIO_REPORT.md) | Generated: library validation and evaluation of all 1,060 scenarios |

Code: `src/staff/hrms/ai-hr/` (engine, knowledge, scenarios, service), `src/app/staff/hrms/_ui/screens-aihr.tsx`
(HR), `_ui/screens-aicall.tsx` (employee), `ai-service/` (FastAPI AI host), `scripts/ai-hr/`.

Commands:
```bash
pnpm tsx scripts/ai-hr/evaluate.ts            # run all scenarios, regenerate SCENARIO_REPORT.md
pnpm tsx scripts/ai-hr/show.ts traffic-03      # print one scenario's conversation
pnpm tsx scripts/ai-hr/build-knowledge.ts      # re-extract product knowledge from docs and screens
pnpm vitest run src/staff/hrms/ai-hr tests/integration/ai-hr.test.ts
pnpm tsx scripts/ai-hr/export-voice-lines.ts   # Naina's real lines -> ai-service/tests/data/naina_lines.json
cd ai-service && python -m pytest -q          # voice service + Hinglish layer (no model needed)
python scripts/benchmark_tts.py --spawn        # real Kokoro benchmark on the AI host
```
