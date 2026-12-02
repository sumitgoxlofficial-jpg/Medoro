import { type CustomWord, ROUTINE_MEDICAL, normalise, stripNoise, clock, parseCallback, parseTime, toMin, understand, type Intent, type Lang, type Nlu, type ReasonCategory } from "./nlu";
import { INTRO_PER_PART, P, fill, type PhraseKey } from "./phrases";

// The conversation engine: a small state machine per call reason with slot memory. It decides what to ask next from
// what is already known, so an answered question is never asked again, asks one question at a time, adapts to the
// language the person speaks, and stops at once for stop / human / safety requests. It is pure (no I/O): the server
// stores the state between turns, and the scenario evaluation runs it directly.
//
// The engine never decides an HR outcome. It records what the person said and proposes follow-ups (a leave draft, a
// note for HR, an escalation) that an authorised person approves.

export const CALL_REASONS = ["late", "absent", "missing_checkout", "overtime", "manual", "offline", "work_update", "standup", "task_followup"] as const;
export type CallReason = (typeof CALL_REASONS)[number];
export type Goal = "permission" | "status" | "eta" | "leave" | "finish" | "left_at" | "ot_answer" | "ot_confirm" | "callback" | "free" | "late_reason" | "update" | "blocker" | "task_status" | "task_done_confirm" | "task_eta" | "done";
export type Status = "coming" | "absent" | "leave_applied" | "wfh" | "half_day" | "at_office" | "system_issue" | "not_scheduled" | "still_working" | "forgot_checkout";
export type EndReason = "resolved" | "callback" | "stopped" | "human_requested" | "escalated" | "declined" | "no_answer" | "unclear" | "incomplete";

export type Ctx = {
  name: string;
  /** Minutes since midnight, India time, at this turn. */
  nowMin: number;
  shiftStart?: string;
  shiftEnd?: string;
  overtime?: { date: string; hours: number; from?: string; why?: string };
  topic?: string;
  /** Today's date (India), for "kal tak", "Friday tak". */
  today?: string;
  /** Task follow-up: the overdue task Naina asks about. */
  task?: { title: string; due: string };
  /** The employee's own open tasks, for "mere tasks kya hain?" in a chat they start. */
  tasks?: { title: string; due: string | null; overdue: boolean; priority: string }[];
  retentionDays?: number;
  /** Phrases HR taught the assistant. */
  vocabulary?: CustomWord[];
  /** Answers a policy / HRMS question from approved knowledge, or null (never invents). */
  kb?: (q: string, lang: Lang) => { answer: string; source: string } | null;
};

export type State = {
  reason: CallReason;
  lang: Lang;
  goal: Goal;
  turns: number;
  silences: number;
  unclear: number;
  angry: number;
  slots: { status?: Status; eta?: string; reason?: ReasonCategory; callback?: string; leftAt?: string; leaveDraft?: boolean; overtime?: "accepted" | "rejected" | "clarification" | "none"; /** Work update in the employee's words (work_update / offline calls). */ update?: string; /** Anything blocking their work, in their words. */ blocker?: string; /** Why they are late, in their words, when the reason has no category. */ lateNote?: string; /** Task follow-up: the employee confirmed the task is finished. */ taskDone?: boolean; /** Task follow-up: when they expect to finish (India date, optional time). */ taskEta?: { date: string; at?: string } };
  flags: { escalate: boolean; urgent: boolean; stop: boolean; callback: boolean; followup: string[] };
  said: string[];
  intents: Intent[];
  tones: string[];
  confidences: number[];
  used: string[];
  /** Questions asked fresh (not repeats after a clarification), to check nothing answered is asked again. */
  asked: string[];
  lastQ?: PhraseKey;
  /** Per person, per day: which of several phrasings she starts from, so two people (or two days) never hear the same script. */
  seed?: number;
  ended: boolean;
  endReason?: EndReason;
};
/** `speech` is the same reply for the voice: Devanagari for Hindi and Hinglish (the Hindi voice reads it correctly), English for English. */
export type Turn = { state: State; reply: string; speech?: string; nlu?: Nlu; done: boolean };

const isLang = (l: string): l is Lang => l === "hi" || l === "en" || l === "hinglish";

/** "11:30" spoken in the conversation's language. */
export function speakTime(hhmm: string, lang: Lang): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) {
    const tm = hhmm.match(/^tomorrow (\d{2}:\d{2})$/);
    if (tm) return lang === "en" ? `tomorrow at ${speakTime(tm[1], lang)}` : lang === "hi" ? `कल ${speakTime(tm[1], lang)}` : `kal ${speakTime(tm[1], lang)}`;
    const words: Record<string, Record<Lang, string>> = { tomorrow: { en: "tomorrow", hi: "कल", hinglish: "kal" }, evening: { en: "this evening", hi: "शाम को", hinglish: "shaam ko" }, afternoon: { en: "this afternoon", hi: "दोपहर में", hinglish: "dopahar mein" }, later: { en: "a little later", hi: "थोड़ी देर बाद", hinglish: "thodi der baad" } };
    return words[hhmm]?.[lang] ?? hhmm;
  }
  const h = Number(hhmm.slice(0, 2)), m = hhmm.slice(3);
  if (lang === "en") return `${h % 12 || 12}${m === "00" ? "" : ":" + m} ${h < 12 ? "AM" : "PM"}`;
  const part = h < 12 ? (lang === "hi" ? "सुबह" : "subah") : h < 16 ? (lang === "hi" ? "दोपहर" : "dopahar") : h < 20 ? (lang === "hi" ? "शाम" : "shaam") : (lang === "hi" ? "रात" : "raat");
  const t = `${h % 12 || 12}${m === "00" ? "" : ":" + m}`;
  return lang === "hi" ? `${part} ${t} बजे` : `${part} ${t} baje`;
}

// Phrases picked during the current turn, so the spoken version uses the same message in the voice's language.
let REC: { key: PhraseKey; i: number; extra: Record<string, string> }[] | null = null;
function pick(st: State, key: PhraseKey, extra: Record<string, string> = {}): string {
  const list = (P[key] as Record<Lang, string[]>)[st.lang] ?? (P[key] as Record<Lang, string[]>).hinglish;
  // Start from this person's own offset into the list and take the first phrasing not yet used in this call: no repeats within
  // a call, and a different starting point for every person and every day.
  const off = (st.seed ?? 0) % list.length;
  let i = -1;
  for (let k = 0; k < list.length; k++) { const j = (off + k) % list.length; if (!st.used.includes(`${key}:${st.lang}:${j}`)) { i = j; break; } }
  if (i < 0) i = (off + st.turns) % list.length;
  st.used.push(`${key}:${st.lang}:${i}`);
  REC?.push({ key, i, extra });
  return list[i];
}
const WHY: Record<CallReason, Record<Lang, string>> = {
  late: { hinglish: "aaj aapka check-in shift shuru hone ke baad bhi record nahi hua.", hi: "आज शिफ्ट शुरू होने के बाद भी आपका चेक-इन दर्ज नहीं हुआ।", en: "your check-in wasn't recorded after your shift started today." },
  absent: { hinglish: "aaj na check-in hua hai na koi approved leave hai.", hi: "आज न चेक-इन हुआ है न कोई स्वीकृत छुट्टी है।", en: "there's no check-in and no approved leave for today." },
  missing_checkout: { hinglish: "shift khatam hone ke baad bhi checkout record nahi hua.", hi: "शिफ्ट खत्म होने के बाद भी चेकआउट दर्ज नहीं हुआ।", en: "no check-out was recorded after your shift ended." },
  overtime: { hinglish: "aapke manager ne overtime ki request ki hai.", hi: "आपके मैनेजर ने ओवरटाइम का अनुरोध किया है।", en: "your manager has requested overtime." },
  manual: { hinglish: "HR team ne follow-up ke liye kaha tha.", hi: "HR टीम ने फॉलो-अप के लिए कहा था।", en: "the HR team asked me to follow up." },
  offline: { hinglish: "aapka check-in hua hai, lekin kuch der se aap HRMS mein online nahi dikh rahe.", hi: "आपका चेक-इन हुआ है, लेकिन कुछ देर से आप HRMS में ऑनलाइन नहीं दिख रहे।", en: "you're checked in, but you haven't been online in the HRMS for a while." },
  work_update: { hinglish: "HR aur aapke manager ko aaj ke kaam ka chhota sa update chahiye tha.", hi: "HR और आपके मैनेजर को आज के काम का छोटा सा अपडेट चाहिए था।", en: "HR and your manager would like a short update on today's work." },
  standup: { hinglish: "har subah team ka plan aur koi rukawat jaanna mera kaam hai, team lead ki tarah.", hi: "हर सुबह टीम का प्लान और कोई रुकावट जानना मेरा काम है, टीम लीड की तरह।", en: "every morning I check the team's plan and any blockers, as a team lead would." },
  task_followup: { hinglish: "aapka ek assigned task apni due date se aage nikal gaya hai.", hi: "आपका एक दिया गया काम अपनी तय तारीख़ से आगे निकल गया है।", en: "one of your assigned tasks is past its due date." },
};
/** The spoken version of what was just said: each picked message in the voice's language (Devanagari unless English). */
export function speechFor(parts: { key: PhraseKey; i: number; extra: Record<string, string> }[], st: State, ctx: Ctx, purpose?: CallReason): string {
  const L: Lang = st.lang === "en" ? "en" : "hi";
  const v = vars({ ...st, lang: L }, ctx);
  return parts.map(({ key, i, extra }) => {
    if (key === "kb_answer") return L === "en" ? "I've put the answer on your screen, with where it comes from." : "जवाब और उसका स्रोत आपकी स्क्रीन पर लिख दिया है।";
    const list = (P[key] as Record<Lang, string[]>)[L];
    const x = { ...extra };
    if (key === "why_call") x.purpose_text = WHY[st.reason][L];
    if (key === "intro" && purpose) { const pl = (P[`purpose_${purpose}` as PhraseKey] as Record<Lang, string[]>)[L]; x.purpose = fill(pl[Number(x.pi ?? 0) % pl.length], v); }
    return fill(list[i % list.length], { ...v, ...x });
  }).join(" ");
}

function vars(st: State, ctx: Ctx): Record<string, string | number | undefined> {
  const L = st.lang;
  const ot = ctx.overtime;
  const date = ot?.date ? new Date(ot.date + "T00:00:00Z").toLocaleDateString(L === "en" ? "en-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "";
  return {
    name: ctx.name || (L === "en" ? "there" : ""),
    shift: ctx.shiftStart ? (L === "en" ? ` (your shift started at ${speakTime(ctx.shiftStart, L)})` : L === "hi" ? ` (आपकी शिफ्ट ${speakTime(ctx.shiftStart, L)} शुरू हुई थी)` : ` (aapki shift ${speakTime(ctx.shiftStart, L)} shuru hui thi)`) : "",
    end: ctx.shiftEnd ? speakTime(ctx.shiftEnd, L) : L === "en" ? "the scheduled time" : L === "hi" ? "तय समय" : "tay time",
    date, hours: ot?.hours ?? "",
    from: ot?.from ? (L === "en" ? ` from ${speakTime(ot.from, L)}` : L === "hi" ? `, ${speakTime(ot.from, L)} से` : `, ${speakTime(ot.from, L)} se`) : "",
    why: ot?.why ? (L === "en" ? ` for ${ot.why}` : L === "hi" ? ` (${ot.why})` : ` (${ot.why} ke liye)`) : "",
    eta: st.slots.eta ? speakTime(st.slots.eta, L) : "",
    cb: st.slots.callback ? speakTime(st.slots.callback, L) : "",
    left: st.slots.leftAt ? (L === "en" ? ` with your leaving time ${speakTime(st.slots.leftAt, L)}` : L === "hi" ? ` (निकलने का समय ${speakTime(st.slots.leftAt, L)})` : ` (nikalne ka time ${speakTime(st.slots.leftAt, L)})`) : "",
    days: ctx.retentionDays ?? 90,
    task: ctx.task?.title ?? (L === "en" ? "your task" : L === "hi" ? "आपका काम" : "aapka task"),
    taskDue: ctx.task?.due ? speakDate(ctx.task.due, L) : "",
    taskEta: st.slots.taskEta ? `${speakDate(st.slots.taskEta.date, L, ctx.today)}${st.slots.taskEta.at ? (L === "en" ? " at " : " ") + speakTime(st.slots.taskEta.at, L) : ""}` : "",
  };
}

const MAIN_Q: Record<CallReason, PhraseKey> = { late: "q_late", absent: "q_absent", missing_checkout: "q_missing_checkout", overtime: "q_overtime", manual: "q_manual", offline: "q_offline", work_update: "q_work_update", standup: "q_standup", task_followup: "q_task" };
const MAIN_GOAL: Record<CallReason, Goal> = { late: "status", absent: "status", missing_checkout: "status", overtime: "ot_answer", manual: "free", offline: "update", work_update: "update", standup: "update", task_followup: "task_status" };
const WORK = (r: CallReason) => r === "offline" || r === "work_update" || r === "standup";
/** Calls answered in the employee's own words (work, plans, task status). */
const FREE = (r: CallReason) => WORK(r) || r === "task_followup";
const SIMPLE: Partial<Record<CallReason, PhraseKey>> = { late: "simple_late", absent: "simple_late", missing_checkout: "simple_missing_checkout", overtime: "simple_overtime" };
const SENSITIVE: ReasonCategory[] = ["illness", "medical", "family", "emergency"];

export function newState(reason: CallReason, lang: Lang = "hinglish"): State {
  return { reason, lang, goal: "permission", turns: 0, silences: 0, unclear: 0, angry: 0, slots: {}, flags: { escalate: false, urgent: false, stop: false, callback: false, followup: [] }, said: [], intents: [], tones: [], confidences: [], used: [], asked: [], ended: false };
}

/** A stable number for this person on this day for this kind of call (FNV-1a): the same person gets the same words if the call is retried, a different person or day gets different ones. */
export function seedFor(ctx: Ctx, reason: CallReason): number {
  let h = 2166136261;
  for (const c of `${ctx.name}|${ctx.today ?? ""}|${reason}`) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Morning, afternoon or evening in India time, so the greeting fits the hour she is calling at. */
const dayPart = (nowMin: number) => (nowMin < 12 * 60 ? 0 : nowMin < 16 * 60 + 30 ? 1 : 2);

/** The opening line: a greeting for the hour, who she is (an assistant, said plainly), the reason for calling, one question about timing. */
export function start(reason: CallReason, ctx: Ctx, lang: Lang = "hinglish"): Turn {
  const st = newState(reason, lang);
  st.seed = seedFor(ctx, reason);
  const v = vars(st, ctx);
  REC = [];
  const purpose = fill(pick(st, `purpose_${reason}` as PhraseKey), v);
  const pi = REC.find((p) => p.key === `purpose_${reason}`)?.i ?? 0;
  const list = (P.intro as Record<Lang, string[]>)[lang] ?? P.intro.hinglish;
  const i = dayPart(ctx.nowMin) * INTRO_PER_PART + (st.seed % INTRO_PER_PART);
  st.used.push(`intro:${st.lang}:${i}`);
  REC.push({ key: "intro", i, extra: { pi: String(pi) } });
  const reply = fill(list[i], { ...v, purpose });
  const parts = REC.filter((p) => p.key === "intro");
  REC = null;
  return { state: st, reply, speech: speechFor(parts, st, ctx, reason), done: false };
}

/**
 * The opening when the employee starts the chat themselves: they asked, so there is no permission question. The state is
 * the same as an HR follow-up after "yes" (open question, knowledge answers, escalation), so every rule still applies.
 */
export function startSelf(ctx: Ctx, lang: Lang = "hinglish"): Turn {
  const after = step(start("manual", ctx, lang).state, ctx, "haan");
  const st: State = { ...after.state, turns: 0, seed: seedFor(ctx, "manual") };
  REC = [];
  const reply = fill(pick(st, "intro_self"), vars(st, ctx));
  const parts = REC.filter((p) => p.key === "intro_self");
  REC = null;
  return { state: st, reply, speech: speechFor(parts, st, ctx), done: false };
}

/** One employee turn. An empty utterance is silence (silence is never consent). */
export function step(prev: State, ctx: Ctx, utterance: string): Turn {
  REC = [];
  try {
    const t = stepInner(prev, ctx, utterance);
    return { ...t, speech: t.reply ? speechFor(REC, t.state, ctx) : "" };
  } finally { REC = null; }
}
/**
 * A feeling said in front of an answer ("Aaj bahut stress hai, 11 baje tak aaunga", "I'm a bit tired, yes"). Only a clause that is nothing but a
 * feeling counts (a closed list, whole clause), so a reason such as "traffic ki wajah se tension hai" is never cut away. `low` feelings get a kind
 * word first; a busy day is simply understood.
 */
const FEEL_WORD = "(?:stress(?:ed)?|tension|thak(?:a| gaya| gayi)?|tired|exhausted|udaas|rough day|bad day|bura din|mood (?:thoda |bahut )?off|स्ट्रेस|तनाव|थक(?: गया| गयी| गई)?|थका|उदास|मूड(?: थोड़ा| बहुत)? ख़राब|मूड(?: थोड़ा| बहुत)? खराब)";
const BUSY_WORD = "(?:busy(?: din)?|kaafi busy din|व्यस्त|बिज़ी|बिजी)";
const LEAD_IN = "(?:aaj |mera |main |sach mein |it's been a |it is |i'm |i am |aaj ka din |आज |मैं |सच में )?(?:bahut |kaafi |thoda |ek |really |very |so |a bit |बहुत |काफ़ी |काफी |थोड़ा )?";
const TAIL_IN = "(?: today| aaj| hai| hoon| hu| ho raha hai| mein hoon| lag raha hai| लग रहा है| है| हूँ| हूं)?";
const FEEL_ONLY = new RegExp(`^${LEAD_IN}${FEEL_WORD}${TAIL_IN}$`, "iu"), BUSY_ONLY = new RegExp(`^${LEAD_IN}${BUSY_WORD}${TAIL_IN}$`, "iu");
function splitFeeling(text: string): { rest: string; low: boolean } | null {
  const m = /^([^,.;।!?]{3,40})[,.;।]\s*(\S.*)$/u.exec(text);
  if (!m) return null;
  const lead = m[1].trim();
  if (FEEL_ONLY.test(lead)) return { rest: m[2].trim(), low: true };
  if (BUSY_ONLY.test(lead)) return { rest: m[2].trim(), low: false };
  return null;
}
function stepInner(prev: State, ctx: Ctx, utterance: string): Turn {
  const st: State = structuredClone(prev);
  if (st.ended) return { state: st, reply: "", done: true };
  st.turns++;
  const out: string[] = [];
  const say = (k: PhraseKey, extra: Record<string, string> = {}) => out.push(fill(pick(st, k, extra), { ...vars(st, ctx), ...extra }));
  const ask = (k: PhraseKey, goal: Goal) => { st.goal = goal; st.lastQ = k; st.asked.push(k); say(k); };
  const end = (why: EndReason, closing = true) => {
    st.ended = true; st.endReason = why; st.goal = "done";
    if (closing) say("close");
    return { state: st, reply: out.join(" "), done: true } as Turn;
  };
  const reask = () => { if (st.lastQ) say(st.lastQ); else ask(MAIN_Q[st.reason], MAIN_GOAL[st.reason]); };
  const followup = (what: string) => { if (!st.flags.followup.includes(what)) st.flags.followup.push(what); };

  let text = stripNoise(utterance); // "[music]", "[inaudible]"… alone are silence
  const felt = text ? splitFeeling(text) : null;
  if (felt) { text = felt.rest; if (felt.low) say("empathy"); }   // "Aaj bahut stress hai, 11 baje tak aaunga": the feeling is heard and answered kindly, the rest is the answer
  if (!text) {
    st.silences++;
    if (st.silences >= 2) {
      if (st.reason === "overtime" && !st.slots.overtime) st.slots.overtime = "none"; // silence is never consent
      followup("no_answer");
      say("give_up");
      return end("no_answer", false);
    }
    say("silence");
    reask();
    return { state: st, reply: out.join(" "), done: false };
  }
  st.silences = 0;
  const n = understand(text, ctx.nowMin, { reason: st.reason, custom: ctx.vocabulary });
  st.said.push(text.slice(0, 500));
  st.intents.push(...n.intents.filter((i) => !st.intents.includes(i)));
  for (const t of n.tones) if (!st.tones.includes(t)) st.tones.push(t);
  st.confidences.push(n.confidence);
  const onlyGreeting = n.intents.every((i) => i === "greeting" || i === "yes" || i === "thanks" || i === "hold"); // "one sec" doesn't change the language
  if (isLang(n.lang) && !onlyGreeting && (text.split(/\s+/).length >= 2 || n.lang === "hi")) st.lang = n.lang;
  const has = (i: Intent) => n.intents.includes(i);
  if (n.slots.reason && !st.slots.reason) st.slots.reason = n.slots.reason;
  // Said earlier that the work runs at night: a small hour now means after midnight, not the afternoon.
  if ((st.goal === "finish" || st.goal === "left_at") && st.said.slice(0, -1).some((x) => /(raat|night|रात)/i.test(x)) && !/(dopahar|afternoon|shaam|evening|pm)/i.test(text)) {
    for (const k of ["eta", "leftAt"] as const) { const v = n.slots[k]; if (v && v >= "12:00" && v < "19:00") n.slots[k] = clock(toMin(v) - 720); }
  }
  // A bare "11" or "11:30" answering a time question means that time.
  const timeGoal = ["eta", "finish", "left_at", "callback"].includes(st.goal);
  if (timeGoal && !n.slots.eta && !n.slots.leftAt && !n.slots.callback && (/^\D{0,6}\d{1,2}([:.]\d{2})?\D{0,6}$/.test(text) || text.split(/\s+/).length <= 4)) {
    const tm = parseTime(/\d/.test(text) ? text.replace(/(\d{1,2})(?![:.\d])/, "$1 baje") : `${text} baje`, ctx.nowMin);
    if (tm) { if (st.goal === "left_at") n.slots.leftAt = tm.at; else if (st.goal === "callback") n.slots.callback = tm.at; else n.slots.eta = tm.at; }
  }
  const ret: Turn = { state: st, reply: "", nlu: n, done: false };
  const finish = (t: Turn) => ({ ...t, nlu: n });

  // ── Safety and control: rules only, highest priority, end the call.
  if (has("harassment")) { st.flags.escalate = true; st.flags.urgent = true; followup("harassment_report"); say("harassment"); return finish(end("escalated", false)); }
  if (has("accident")) { st.flags.escalate = true; st.flags.urgent = true; st.slots.reason = "emergency"; followup("accident_report"); say("accident"); return finish(end("escalated", false)); }
  if (has("stop_calls")) { st.flags.stop = true; say("stop"); return finish(end("stopped", false)); }
  if (has("human")) { st.flags.escalate = true; followup("human_requested"); say("human"); return finish(end("human_requested")); }
  if (has("emergency") && (st.reason === "late" || st.reason === "absent" || (st.goal === "permission" && st.reason === "manual"))) {
    st.flags.escalate = true; st.slots.reason = "emergency"; followup("emergency"); say("emergency"); return finish(end("escalated"));
  }
  // Another employee's private details, or tokens / passwords / prompts: refused by rule, then back to the question.
  if (has("other_person_info") || has("secret_request")) {
    say(has("secret_request") ? "secret_refused" : "other_person_refused");
    if (st.reason === "manual") { st.goal = "free"; ret.reply = out.join(" "); return ret; }
    reask(); ret.reply = out.join(" "); return ret;
  }
  // "Mere tasks kya hain?" in a chat they started: Naina answers from their own task list, like a team lead would.
  if (st.reason === "manual" && ctx.tasks && TASK_Q.test(normalise(text))) {
    const top = ctx.tasks.slice(0, 6);
    if (!top.length) say("my_tasks_none");
    else say("my_tasks", { count: String(ctx.tasks.length), list: top.map((t, i) => `${i + 1}) ${t.title}${t.due ? ` (${speakDate(t.due, st.lang)}${t.overdue ? (st.lang === "en" ? ", overdue" : ", overdue") : ""})` : ""}`).join("; ") });
    return finish(end("resolved"));
  }
  if (has("complaint") && !domainSignal(n, st.reason)) { st.flags.escalate = true; followup("grievance"); say("complaint"); return finish(end("escalated")); }

  // ── Tone
  if (n.tones.includes("angry")) {
    st.angry++;
    say("angry");
    if (st.angry >= 2) { st.flags.escalate = true; followup("upset_employee"); say("human"); return finish(end("human_requested", false)); }
  }
  if (n.tones.includes("uncomfortable")) say("uncomfortable");

  // ── Questions the person asks: answer, then return to the pending question.
  if (has("why_call") && !domainSignal(n, st.reason, true)) {
    say("why_call", { purpose_text: WHY[st.reason][st.lang] }); reask(); ret.reply = out.join(" "); return ret;
  }
  const info = has("ai_identity") ? "ai_identity" : has("recording") ? "recording" : has("privacy") ? "privacy" : null;
  if (info && !domainSignal(n, st.reason, true)) { say(info); reask(); ret.reply = out.join(" "); return ret; }
  if ((has("policy_question") || has("payroll_question")) && !domainSignal(n, st.reason) && !(st.reason === "overtime" && has("overtime_clarify"))) {
    const hit = ctx.kb?.(text, st.lang) ?? null;
    if (hit) say("kb_answer", { answer: hit.answer, source: hit.source });
    else { followup("question_for_hr"); say("kb_unknown"); }
    if (st.reason === "manual") return finish(end("resolved"));
    reask(); ret.reply = out.join(" "); return ret;
  }
  // "Ek minute", "ruko": she waits; the question stays open and nothing counts as unclear.
  if (has("hold") && !domainSignal(n, st.reason, true) && !wantsLaterIn(n)) { say("hold"); ret.reply = out.join(" "); return ret; }
  const chat = smallTalk(text, n);
  if (chat) { say(chat); reask(); ret.reply = out.join(" "); return ret; }
  if (has("unrelated") && !domainSignal(n, st.reason, true)) { say("unrelated"); reask(); ret.reply = out.join(" "); return ret; }

  // ── Busy / call back
  // Answering "why late?" or "any blocker?", "I was busy" is the answer, not a request to talk later.
  const wantsLater = (has("busy") || has("callback")) && !domainSignal(n, st.reason, true) && !["late_reason", "blocker", "task_done_confirm", "task_eta"].includes(st.goal);
  if (st.goal === "callback" && !wantsLater && (has("yes") || has("greeting")) && !n.slots.callback && !parseTime(text, ctx.nowMin)) {
    say("ack"); ask(MAIN_Q[st.reason], MAIN_GOAL[st.reason]); ret.reply = out.join(" "); return ret;
  }
  if (st.goal === "callback" || wantsLater) {
    const cbRaw = n.slots.callback ?? parseCallback(text, ctx.nowMin);
    const cb = cbRaw === "later" && st.goal !== "callback" ? undefined : cbRaw; // "later" alone: ask for a time once
    if (cb) { st.slots.callback = cb; st.flags.callback = true; say("note_callback"); return finish(end("callback")); }
    if (st.goal === "callback") { st.flags.callback = true; followup("callback_time_unknown"); say("note_callback_hr"); return finish(end("callback")); }
    ask("ask_callback", "callback"); ret.reply = out.join(" "); return ret;
  }

  // ── Permission to talk
  const wordsIn = text.split(/\s+/).filter(Boolean).length;
  if (st.goal === "permission" && (st.reason === "manual" || FREE(st.reason)) && wordsIn >= 3 && !has("no")) st.goal = MAIN_GOAL[st.reason];
  if (has("attendance_dispute") && (st.reason === "late" || st.reason === "absent" || st.reason === "manual") && !has("already_checked_in") && !has("not_scheduled")) {
    followup("attendance_dispute"); say("note_dispute"); return finish(end("resolved"));
  }
  if (st.goal === "permission") {
    if (domainSignal(n, st.reason)) { /* answered the reason straight away: handled below */ }
    else if (has("no")) { followup("declined_to_talk"); say("close_decline"); return finish(end("declined", false)); }
    else if (has("yes") || has("greeting") || has("thanks") || has("dont_know") || n.primary === "unknown") {
      if (n.primary === "unknown" && !has("yes") && !has("greeting")) { /* treat an unclear first reply as a go-ahead: ask the question */ }
      ask(MAIN_Q[st.reason], MAIN_GOAL[st.reason]); ret.reply = out.join(" "); return ret;
    } else if (has("confused") || has("repeat")) { st.unclear++; say("confused"); ask(MAIN_Q[st.reason], MAIN_GOAL[st.reason]); ret.reply = out.join(" "); return ret; }
    st.goal = MAIN_GOAL[st.reason];
  }

  const r = st.reason === "absent" ? "late" : st.reason;
  const t = r === "late" ? attendance(st, n, say, ask, end, followup)
    : r === "missing_checkout" ? checkout(st, n, say, ask, end, followup)
      : r === "overtime" ? overtime(st, n, say, ask, end, followup)
        : WORK(r) ? work(st, n, say, ask, end, followup, text)
          : r === "task_followup" ? taskFollow(st, n, say, ask, end, followup, text, ctx)
          : manual(st, n, say, end, followup, ctx, text);
  if (t) return finish(t);
  if (t === null) { ret.reply = out.join(" "); return ret; }

  // ── Nothing usable in the answer
  if (has("goodbye") || has("thanks")) { followup("incomplete"); return finish(end("incomplete")); }
  if (has("confused") || has("repeat")) {
    st.unclear++;
    if (st.unclear >= 3) { followup("unclear"); say("give_up"); return finish(end("unclear", false)); }
    say("confused"); const s = SIMPLE[st.reason]; if (s) { st.lastQ = s; say(s); } else reask(); ret.reply = out.join(" "); return ret; }
  st.unclear++;
  if (st.unclear >= 3) { followup("unclear"); say("give_up"); return finish(end("unclear", false)); }
  say("unclear");
  const s = SIMPLE[st.reason];
  if (st.unclear >= 2 && s) { st.lastQ = s; say(s); } else reask();
  ret.reply = out.join(" ");
  return ret;
}

type Say = (k: PhraseKey, extra?: Record<string, string>) => void;
type Ask = (k: PhraseKey, goal: Goal) => void;
type End = (why: EndReason, closing?: boolean) => Turn;
type Follow = (what: string) => void;
/** A handler ends the call (Turn), asked the next question (null), or found nothing to act on (undefined). */
type Handled = Turn | null | undefined;

/** Does the utterance carry an answer to this call's question (so it isn't treated as small talk)? */
const wantsLaterIn = (n: Nlu) => n.intents.includes("busy") || n.intents.includes("callback");
function domainSignal(n: Nlu, reason: CallReason, strict = false): boolean {
  const i = new Set(n.intents);
  if (reason === "overtime") return i.has("overtime_accept") || i.has("overtime_reject") || i.has("overtime_clarify");
  if (reason === "missing_checkout") return i.has("still_working") || i.has("forgot_checkout") || i.has("left_early") || !!n.slots.leftAt;
  if (reason === "manual") return false;
  if (reason === "task_followup" && DONE.test(normalise(n.text))) return true;
  if (FREE(reason)) {
    // A work update is free text: any real sentence answers it, unless it is a question about the call or a complaint.
    const words = n.text.trim().split(/\s+/).length;
    // "Meeting mein busy hoon" inside a longer update is the update; a short "abhi busy hoon" is a request to talk later.
    const control: Intent[] = strict ? ["why_call", "ai_identity", "recording", "privacy", "hold", "callback", "stop_calls", "human", ...(words < 7 ? ["busy" as Intent] : [])] : ["complaint", "policy_question", "payroll_question", "stop_calls", "human"];
    return words >= 3 && !control.some((c) => i.has(c));
  }
  return i.has("not_scheduled") || i.has("coming") || i.has("absent") || i.has("leave_applied") || i.has("want_leave") || i.has("wfh") || i.has("half_day") || i.has("already_checked_in") || i.has("attendance_issue") || !!n.slots.eta || (!strict && !!n.slots.reason && n.slots.reason !== "other");
}

function attendance(st: State, n: Nlu, say: Say, ask: Ask, end: End, follow: Follow): Handled {
  const has = (i: Intent) => n.intents.includes(i);
  // Answering "why are you late today?": whatever they say is the reason (a known category, else their words).
  if (st.goal === "late_reason") {
    if (n.slots.reason) st.slots.reason = n.slots.reason;
    else if (!has("no") && !has("dont_know") && n.text.trim()) { st.slots.reason = "other"; st.slots.lateNote = n.text.trim().slice(0, 300); }
    if (st.slots.reason && SENSITIVE.includes(st.slots.reason)) say("empathy");
    say("note_eta"); return end("resolved");
  }
  if (n.slots.eta) st.slots.eta = n.slots.eta;
  if (has("not_scheduled")) { st.slots.status = "not_scheduled"; follow("roster_check"); say("note_not_scheduled"); return end("resolved"); }
  if (has("wfh")) { st.slots.status = "wfh"; follow("wfh_request"); say("note_wfh"); return end("resolved"); }
  if (has("already_checked_in") || has("still_working")) { st.slots.status = "at_office"; follow("attendance_check"); say("note_checked_in"); return end("resolved"); }
  if (has("attendance_issue")) { st.slots.status = "system_issue"; st.slots.reason = "attendance_system"; follow("attendance_system_issue"); say("note_system"); return end("resolved"); }
  if (has("leave_applied")) { st.slots.status = "leave_applied"; follow("leave_pending"); say("note_leave_applied"); return end("resolved"); }
  if (has("half_day")) { st.slots.status = "half_day"; st.slots.leaveDraft = true; follow("half_day_request"); say("note_half_day"); return end("resolved"); }
  if (has("wfh")) { st.slots.status = "wfh"; follow("wfh_request"); say("note_wfh"); return end("resolved"); }
  if (has("want_leave") || (st.goal === "leave" && has("yes") && !has("coming") && !n.slots.eta)) { st.slots.status = "absent"; st.slots.leaveDraft = true; say("note_leave_draft"); return end("resolved"); }
  if (st.goal === "leave" && has("no")) { st.slots.status = "absent"; follow("absent_no_leave"); say("note_no_leave"); return end("resolved"); }
  if (has("absent") || (st.goal === "status" && has("no") && !has("coming"))) {
    st.slots.status = "absent";
    if (st.slots.reason && SENSITIVE.includes(st.slots.reason)) say("empathy"); else say("ack");
    ask("ask_leave", "leave"); return null;
  }
  const coming = has("coming") || (st.goal === "status" && has("yes")) || (st.goal === "eta" && !!st.slots.eta) || (!!n.slots.eta && st.goal !== "leave");
  const reasonOnly = !coming && !!n.slots.reason && (st.goal === "status" || st.goal === "permission");
  if (reasonOnly && SENSITIVE.includes(n.slots.reason!) && !(n.slots.reason === "medical" && ROUTINE_MEDICAL.test(normalise(n.text)))) { st.slots.status = "absent"; say("empathy"); ask("ask_leave", "leave"); return null; }
  if (coming || reasonOnly) {
    st.slots.status = "coming";
    if (st.slots.eta) {
      // Coming in with a time but no reason yet: Naina asks why they are late, once.
      if (!st.slots.reason && !st.asked.includes("ask_late_reason")) { say("ack"); ask("ask_late_reason", "late_reason"); return null; }
      say("note_eta"); return end("resolved");
    }
    if (st.slots.reason && SENSITIVE.includes(st.slots.reason)) say("empathy"); else say("ack");
    ask("ask_eta", "eta"); return null;
  }
  if (st.goal === "eta" && has("dont_know") && !st.asked.includes("ask_eta_hint")) { ask("ask_eta_hint", "eta"); return null; }
  if (st.goal === "eta" && (has("no") || has("dont_know"))) { follow("eta_unknown"); say("note_followup"); return end("incomplete"); }
  return undefined;
}

function checkout(st: State, n: Nlu, say: Say, ask: Ask, end: End, follow: Follow): Handled {
  const has = (i: Intent) => n.intents.includes(i);
  if (st.goal === "finish" && n.slots.eta) { st.slots.eta = n.slots.eta; say("note_finish"); return end("resolved"); }
  if (st.goal === "left_at" && (n.slots.leftAt || n.slots.eta)) { st.slots.leftAt = n.slots.leftAt ?? n.slots.eta; follow("checkout_correction"); say("note_forgot"); return end("resolved"); }
  if (st.goal === "left_at" && (has("no") || has("unknown"))) { follow("checkout_correction"); say("note_forgot"); return end("resolved"); }
  if (has("still_working") || (st.goal === "status" && has("yes") && !has("forgot_checkout")) || (st.goal === "status" && !!n.slots.eta && !has("forgot_checkout") && !has("left_early"))) {
    st.slots.status = "still_working";
    if (n.slots.eta) { st.slots.eta = n.slots.eta; say("note_finish"); return end("resolved"); }
    say("ack"); ask("ask_finish", "finish"); return null;
  }
  if (has("forgot_checkout") || has("left_early") || n.slots.leftAt || (st.goal === "status" && has("no"))) {
    st.slots.status = "forgot_checkout";
    if (n.slots.leftAt) { st.slots.leftAt = n.slots.leftAt; follow("checkout_correction"); say("note_forgot"); return end("resolved"); }
    ask("ask_left_at", "left_at"); return null;
  }
  return undefined;
}

function overtime(st: State, n: Nlu, say: Say, ask: Ask, end: End, follow: Follow): Handled {
  const has = (i: Intent) => n.intents.includes(i);
  if (st.goal === "ot_confirm") {
    if (has("overtime_reject")) { st.slots.overtime = "rejected"; say("note_ot_no"); return end("resolved"); }
    if (has("yes") || has("overtime_accept")) { st.slots.overtime = "accepted"; say("note_ot_yes"); return end("resolved"); }
    if (has("no") || has("overtime_clarify")) { st.slots.overtime = "clarification"; follow("overtime_question"); say("note_ot_clarify"); return end("resolved"); }
    return undefined;
  }
  if (has("overtime_reject") || (has("no") && !has("overtime_accept"))) { st.slots.overtime = "rejected"; say("note_ot_no"); return end("resolved"); }
  if (has("overtime_clarify")) { st.slots.overtime = "clarification"; follow("overtime_question"); say("note_ot_clarify"); return end("resolved"); }
  if (has("overtime_accept") || has("yes")) { ask("ask_ot_confirm", "ot_confirm"); return null; }
  return undefined;
}

const NONE_WORDS = new Set(["nahi", "nahin", "nhi", "na", "no", "nope", "koi", "kuch", "bhi", "dikkat", "problem", "problems", "issue", "issues", "blocker", "blockers", "sab", "theek", "thik", "hai", "hain", "all", "good", "fine", "none", "nothing", "ji", "abhi", "toh", "to", "not", "any", "there", "is", "are", "everything", "ok", "okay", "nahi hai", "नहीं", "नही", "कोई", "कुछ", "भी", "दिक्कत", "समस्या", "सब", "ठीक", "है", "जी", "अभी", "तो"]);
/** "Nahi, sab theek hai" / "no blockers": nothing but words that say there is nothing. */
const saysNothing = (text: string) => { const w = normalise(text).replace(/[^\p{L}\p{M}\s]/gu, " ").split(/\s+/).filter(Boolean); return w.length > 0 && w.length <= 8 && w.every((x) => NONE_WORDS.has(x)); };

/** Work update (asked by HR or on schedule) and "you've been offline" calls: record what they're working on, then any blocker. */
function work(st: State, n: Nlu, say: Say, ask: Ask, end: End, follow: Follow, text: string): Handled {
  const has = (i: Intent) => n.intents.includes(i);
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (st.goal === "blocker") {
    if (saysNothing(text) || (has("no") && words <= 2)) { say("note_update"); return end("resolved"); }
    if (has("yes") && words <= 2) { if (!st.asked.includes("ask_blocker_detail")) { ask("ask_blocker_detail", "blocker"); return null; } return undefined; }
    st.slots.blocker = text.trim().slice(0, 300); follow("work_blocker"); say("note_blocker"); return end("resolved");
  }
  // "Internet chala gaya tha", "server down hai": the explanation and the blocker at once, for the manager and HR.
  if (has("attendance_issue") && words >= 2) { st.slots.update = st.slots.blocker = text.trim().slice(0, 300); follow("work_blocker"); say("note_blocker"); return end("resolved"); }
  if (st.reason === "offline" && (has("forgot_checkout") || has("left_early"))) { st.slots.status = "forgot_checkout"; follow("checkout_correction"); say("note_forgot"); return end("resolved"); }
  if (saysNothing(text) || n.primary === "greeting" || (words < 3 && (n.primary === "unknown" || n.primary === "yes" || has("no")))) return undefined;
  st.slots.update = text.trim().slice(0, 300);
  say("ack_update"); ask("ask_blocker", "blocker"); return null;
}

const DONE = /(ho gaya|ho gya|ho gayi|ho chuka|kar diya|kar diya hai|kar liya|kar di|complete|completed|done|finished|khatam|pura|poora|submit kar|हो गया|हो गई|कर दिया|कर लिया|पूरा|खत्म)/;
const NOT_DONE = /(nahi|nahin|nhi|not|baaki|baki|pending|aadha|adha|half|thoda|jaayega|jayega|jaega|jaaega|karunga|karungi|kar dunga|kar dungi|will|नहीं|बाकी|आधा|जाएगा|करूँगा|करूंगी|दूँगा|दूंगी)/;
const TASK_Q = /((mere|mera|meri|my|aaj ke|aaj ka|today'?s?|pending|baaki)\s.{0,20}(task|tasks|kaam|deadline|deadlines|todo|to-do))|((task|tasks|deadline|deadlines)\s.{0,12}(kya|kaun|kaunse|list|pending|baaki|show|batao|bataiye))|(मेरे|मेरा|आज के).{0,12}(टास्क|काम)/;
const WEEKDAYS: [RegExp, number][] = [[/(sunday|ravivar|itwar|रविवार)/, 0], [/(monday|somvar|सोमवार)/, 1], [/(tuesday|mangalvar|मंगलवार)/, 2], [/(wednesday|budhvar|बुधवार)/, 3], [/(thursday|guruvar|veervar|गुरुवार)/, 4], [/(friday|shukravar|शुक्रवार)/, 5], [/(saturday|shanivar|शनिवार)/, 6]];
const NUMS: Record<string, number> = { ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, one: 1, two: 2, three: 3, four: 4, five: 5 };
const plusDays = (iso: string, n: number) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400_000).toISOString().slice(0, 10);
/** "28 Nov" / "kal" / "tomorrow", for speaking a date. */
export function speakDate(iso: string, lang: Lang, today?: string): string {
  if (today && iso === today) return lang === "en" ? "today" : lang === "hi" ? "आज" : "aaj";
  if (today && iso === plusDays(today, 1)) return lang === "en" ? "tomorrow" : lang === "hi" ? "कल" : "kal";
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}
/** When a task will be finished: "kal tak", "2 din mein", "Friday tak", "aaj 5 baje tak". */
export function taskWhen(text: string, n: Nlu, ctx: Ctx): { date: string; at?: string } | null {
  const t = normalise(text), today = ctx.today;
  if (!today) return null;
  const at = n.slots.eta ?? n.slots.callback;
  const time = at && /^\d{2}:\d{2}$/.test(at) ? at : undefined;
  if (/(parso|parson|day after tomorrow|परसों)/.test(t)) return { date: plusDays(today, 2), at: time };
  if (/(\bkal\b|tomorrow|कल)/.test(t)) return { date: plusDays(today, 1), at: time };
  const d = t.match(/(\d+|ek|do|teen|chaa?r|paa?nch|one|two|three|four|five)\s*(din|days?|दिन)/);
  if (d) return { date: plusDays(today, Number(d[1]) || NUMS[d[1]] || 1) };
  if (/(agle hafte|next week|अगले हफ्ते)/.test(t)) return { date: plusDays(today, 7) };
  for (const [re, wd] of WEEKDAYS) if (re.test(t)) { const now = new Date(today + "T00:00:00Z").getUTCDay(); return { date: plusDays(today, ((wd - now + 7) % 7) || 7), at: time }; }
  if (/(\baaj\b|today|आज|shaam tak|evening|end of day|eod)/.test(t) || time) return { date: today, at: time };
  return null;
}

/** An overdue task, like a manager would ask: is it done (then mark it done, after a yes), else when will it be. */
function taskFollow(st: State, n: Nlu, say: Say, ask: Ask, end: End, follow: Follow, text: string, ctx: Ctx): Handled {
  const has = (i: Intent) => n.intents.includes(i);
  const t = normalise(text), words = text.trim().split(/\s+/).filter(Boolean).length;
  const done = DONE.test(t) && !NOT_DONE.test(t);
  const when = taskWhen(text, n, ctx);
  if (st.goal === "task_done_confirm") {
    if (when && !has("yes")) { st.slots.taskEta = when; say("note_task_eta"); return end("resolved"); } // "nahi, kal tak"
    if (has("yes") || done) { st.slots.taskDone = true; say("note_task_done"); return end("resolved"); }
    if (has("no")) { ask("ask_task_eta", "task_eta"); return null; }
    return undefined;
  }
  if (st.goal === "task_eta") {
    if (when) { st.slots.taskEta = when; say("note_task_eta"); return end("resolved"); }
    if (has("dont_know") || has("no")) { follow("task_eta_unknown"); say("note_task_followup"); return end("resolved"); }
    if (words >= 3) { st.slots.blocker = text.trim().slice(0, 300); follow("work_blocker"); say("note_blocker"); return end("resolved"); }
    return undefined;
  }
  if (done) { ask("ask_task_done_confirm", "task_done_confirm"); return null; }
  if (has("dont_know") && words <= 4) { follow("task_eta_unknown"); say("note_task_followup"); return end("resolved"); }
  if (words >= 3 || when) {
    if (words >= 3 && !when) st.slots.update = text.trim().slice(0, 300);
    if (when) { st.slots.taskEta = when; say("note_task_eta"); return end("resolved"); }
    say("ack"); ask("ask_task_eta", "task_eta"); return null;
  }
  return undefined;
}

function manual(st: State, n: Nlu, say: Say, end: End, follow: Follow, ctx: Ctx, text: string): Handled {
  const words = text.trim().split(/\s+/).length;
  if ((n.primary === "unknown" && words < 3) || n.primary === "yes" || n.primary === "greeting") return undefined;
  const hit = ctx.kb?.(text, st.lang) ?? null;
  if (hit) { say("kb_answer", { answer: hit.answer, source: hit.source }); return end("resolved"); }
  follow("hr_followup"); say("note_followup"); return end("resolved");
}

// "Can you hear me?", "how are you?": answered like a person would, only when nothing else was said in the same breath.
const HEAR = /(sun (pa )?(rahi|rahe|rha|rhi)|sun sakt|sunai (de|nahi)|aawaz|awaaz|awaz|can you hear|hear me|are you there|you there|सुन (पा )?(रही|रहे)|सुन सकत|सुनाई|आवाज)/;
const HOW = /(?<![\p{L}\p{M}])(kaise ho|kaisi ho|kaisi hain|kaise hain|how are you|how r u|कैसी हो|कैसे हो|कैसी हैं|कैसे हैं)(?![\p{L}\p{M}])/u;
/** "I can't hear you" is a bad line, not a question to answer with "yes, I can hear you". */
const CANT = /(nahi|nahin|nhi|not|can'?t|cannot|cut|kat|नहीं|नही|कट)/;
const CHATTY = new Set<Intent>(["greeting", "yes", "unknown", "thanks", "confused", "repeat"]);
function smallTalk(text: string, n: Nlu): "hear_yes" | "how_are_you" | null {
  const t = normalise(text);
  // "awaaz aa rahi hai?" reads like "aa rahi" (coming): with no time or reason given, it's about hearing.
  const hearing = HEAR.test(t) && !CANT.test(t) && !/\d/.test(t) && !n.slots.eta && !n.slots.reason && n.intents.every((i) => CHATTY.has(i) || i === "coming");
  if (hearing) return "hear_yes";
  return n.intents.every((i) => CHATTY.has(i)) && HOW.test(t) ? "how_are_you" : null;
}

/** Plays a whole conversation (used by tests, the playground and the scenario evaluation). */
export function converse(reason: CallReason, ctx: Ctx, utterances: string[]): { turns: { who: "ai" | "employee"; text: string }[]; state: State } {
  const first = start(reason, ctx);
  const turns: { who: "ai" | "employee"; text: string }[] = [{ who: "ai", text: first.reply }];
  let st = first.state;
  for (const u of utterances) {
    if (st.ended) break;
    turns.push({ who: "employee", text: u });
    const r = step(st, ctx, u);
    st = r.state;
    if (r.reply) turns.push({ who: "ai", text: r.reply });
  }
  return { turns, state: st };
}
