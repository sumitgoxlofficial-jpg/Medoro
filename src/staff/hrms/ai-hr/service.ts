import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { seal, unseal } from "@/server/vault";
import { enforce } from "@/server/ratelimit";
import { log } from "@/server/log";
import { addDays, dateOnly, isoOf, todayISO } from "@/lib/dates";
import { audit, can, holders, loadSettings, need, needAdmin, notify, type Me } from "../auth";
import { APPLY_IDS, leaveLabel, toMin as hhmmToMin, type Settings } from "../constants";
import { applyLeave, decideLeave, istClock, weekend } from "../time";
import { answerFirstSteps, firstDayTick, isFirstDay } from "./first-day";
import { CALL_REASONS, start, startSelf, step, type CallReason, type Ctx, type State } from "./engine";
import { understand, clock, normalise, REASONS, TEACHABLE_INTENTS, type CustomWord, type Lang } from "./nlu";
import { buildOutput, type CallOutput } from "./output";
import { Index, kbFrom, productDocs, type KDoc } from "./knowledge";
import { passages } from "../ally-knowledge";
import * as ai from "./ai-client";
import { evaluateAll } from "./evaluate";
import { speechFilesStatus } from "./speech-files";
import { LIBRARY_VERSION, parseExpect, scenarios as libraryScenarios, validateLibrary, type Scenario } from "./scenarios";
import { converse } from "./engine";
import { mailEnabled, sendMail } from "@/server/mail";
import { aiHrDigestMail, nainaMissedCallMail } from "../mails";
import { digestWeek, type DigestStats } from "./digest";
import { pushTo } from "./push";
import { GOOGLE_VOICES, externalTtsAllowed, googleConfigured, googleSpeak, monthUsage, type GoogleVoice } from "./google-tts";

// The AI HR Assistant's server side. It detects attendance exceptions from the HRMS's own records (the same shift,
// leave, holiday and weekly-off rules the attendance screens use), schedules a conversation per event exactly once,
// notifies the employee in the HRMS (and on WhatsApp if they opted in), runs the conversation turn by turn, stores a
// validated outcome, and proposes follow-ups for HR to approve. It never changes attendance, leave, pay or overtime.

export const ORG_ID = "medoro"; // the HRMS is single-organisation (docs/ai-hr-assistant/AUDIT.md)

// ── Configuration (HrSetting key "aiHr"). Off until the super admin turns it on.
const rule = z.object({ enabled: z.boolean(), afterMin: z.number().int().min(0).max(600) });
export const configSchema = z.object({
  enabled: z.boolean(),
  rules: z.object({
    late: rule, absent: rule, missing_checkout: rule, overtime: z.object({ enabled: z.boolean() }),
    /** Checked in, shift running, but no HRMS tab open for afterMin minutes: Naina calls to ask what they're working on. */
    offline: rule.default({ enabled: true, afterMin: 30 }),
  }),
  /** Naina asks everyone checked in (and not checked out) for a short work update once a day, at this time (India). */
  workUpdate: z.object({ enabled: z.boolean(), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }).default({ enabled: true, at: "16:00" }),
  /** Team lead: a short morning stand-up (today's plan, any blocker), this many minutes after check-in. Once a day. */
  standup: z.object({ enabled: z.boolean(), afterMin: z.number().int().min(0).max(240) }).default({ enabled: true, afterMin: 20 }),
  /** Manager: from this time, Naina follows up on each person's most overdue open task (once a day per person). */
  taskFollowup: z.object({ enabled: z.boolean(), at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }).default({ enabled: true, at: "11:30" }),
  /** Team lead: the reporting manager is told when someone is running late or absent, with the reason and time. */
  tellManager: z.boolean().default(true),
  /** A call that rings unanswered sends the employee an email: "Naina called you, call her back" (once per call). */
  missedCallEmail: z.boolean().default(true),
  maxAttempts: z.number().int().min(1).max(3),
  retryGapMin: z.number().int().min(5).max(240),
  callingFrom: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  callingTo: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  retentionDays: z.number().int().min(7).max(365),
  llmAssist: z.boolean(),
  voice: z.boolean(),
  /** Where speech is recognised: in the employee's browser (free, nothing to host), on the AI host, or nowhere (text only). */
  speech: z.enum(["browser", "server", "off"]),
  /** Browser speech model: base (~80 MB once, faster) or small (~250 MB once, better Hindi). */
  sttModel: z.enum(["whisper-base", "whisper-small"]),
  /** Where browsers download the speech model from: Hugging Face (default) or this server (scripts/office/fetch-speech-model.sh). */
  modelSource: z.enum(["huggingface", "self"]),
  /**
   * How a call hears the employee in browser mode: "device" is the browser's built-in recognition (instant, live
   * captions; Chrome sends the audio to Google, Safari to Apple, Medoro keeps only the text), with the in-browser
   * Whisper model as the fallback; "whisper" always uses the in-browser model (nothing leaves the device, ~80 MB once).
   */
  recognizer: z.enum(["device", "whisper"]).default("device"),
  /**
   * Whose voice Naina speaks with: "server" is Medoro's own Hindi female voice (Kokoro-82M, self-hosted on the AI host;
   * the same voice on every phone and laptop, nothing to install, no per-use cost), "device" is each device's own voice,
   * "google" is Google Cloud TTS (external and paid beyond its free allowance: only offered when the deployment sets
   * AI_HR_ALLOW_EXTERNAL_TTS=1). If the chosen voice can't answer, the device's voice is used, else captions only.
   */
  voiceFrom: z.enum(["server", "device", "google"]).default("device"),
  /** With voiceFrom "server": Kokoro's female Hindi voice (hf_alpha by default; hf_beta to compare) and speaking speed. */
  kokoroVoice: z.enum(["hf_alpha", "hf_beta"]).default("hf_alpha"),
  speakingSpeed: z.number().min(0.8).max(1.2).default(0.95),
  /** The language Naina opens in; she follows the employee's language after their first answer. */
  defaultLang: z.enum(["hinglish", "hi", "en"]).default("hinglish"),
  /** An open conversation with no activity for this long is closed (incomplete for HR, or simply over for a chat the employee started). */
  idleTimeoutMin: z.number().int().min(5).max(240).default(30),
  /** With voiceFrom "google": which natural female voice (google-tts.ts), and the most characters a month (free allowance). */
  googleVoice: z.enum(Object.keys(GOOGLE_VOICES) as [GoogleVoice, ...GoogleVoice[]]).default("hi-IN-Chirp3-HD-Kore"),
  googleMonthlyChars: z.number().int().min(10_000).max(5_000_000).default(900_000),
  /** A weekly summary email to everyone with Attendance & leave (Monday), when email is set up. */
  weeklyDigest: z.boolean().default(true),
});
export type AiHrConfig = z.infer<typeof configSchema>;
export const DEFAULT_CONFIG: AiHrConfig = {
  enabled: false,
  rules: { late: { enabled: true, afterMin: 10 }, absent: { enabled: true, afterMin: 30 }, missing_checkout: { enabled: true, afterMin: 15 }, overtime: { enabled: true }, offline: { enabled: true, afterMin: 30 } },
  workUpdate: { enabled: true, at: "16:00" }, missedCallEmail: true, standup: { enabled: true, afterMin: 20 }, taskFollowup: { enabled: true, at: "11:30" }, tellManager: true,
  maxAttempts: 3, retryGapMin: 20, callingFrom: "08:00", callingTo: "21:00", retentionDays: 90, llmAssist: true, voice: true, speech: "browser", sttModel: "whisper-base", modelSource: "huggingface", recognizer: "device", voiceFrom: "device", kokoroVoice: "hf_alpha", speakingSpeed: 0.95, defaultLang: "hinglish", idleTimeoutMin: 30, googleVoice: "hi-IN-Chirp3-HD-Kore", googleMonthlyChars: 900_000, weeklyDigest: true,
};
export async function loadConfig(): Promise<AiHrConfig> {
  const v = ((await db.hrSetting.findUnique({ where: { key: "aiHr" } }))?.value ?? {}) as Partial<AiHrConfig>;
  return { ...DEFAULT_CONFIG, ...v, rules: { ...DEFAULT_CONFIG.rules, ...(v.rules ?? {}) }, workUpdate: { ...DEFAULT_CONFIG.workUpdate, ...(v.workUpdate ?? {}) }, standup: { ...DEFAULT_CONFIG.standup, ...(v.standup ?? {}) }, taskFollowup: { ...DEFAULT_CONFIG.taskFollowup, ...(v.taskFollowup ?? {}) } };
}
export async function saveConfig(me: Me, raw: unknown) {
  needAdmin(me);
  const c = configSchema.parse(raw);
  if (hhmmToMin(c.callingTo) <= hhmmToMin(c.callingFrom)) throw new UserError("Calling hours must end after they start.");
  await db.hrSetting.upsert({ where: { key: "aiHr" }, update: { value: c }, create: { key: "aiHr", value: c } });
  await audit(me, "AI HR Assistant settings changed", `${c.enabled ? "on" : "off"} · late ${c.rules.late.enabled ? c.rules.late.afterMin + "m" : "off"} · absent ${c.rules.absent.enabled ? c.rules.absent.afterMin + "m" : "off"} · checkout ${c.rules.missing_checkout.enabled ? c.rules.missing_checkout.afterMin + "m" : "off"} · offline ${c.rules.offline.enabled ? c.rules.offline.afterMin + "m" : "off"} · work update ${c.workUpdate.enabled ? c.workUpdate.at : "off"} · missed-call email ${c.missedCallEmail ? "on" : "off"} · stand-up ${c.standup.enabled ? c.standup.afterMin + "m" : "off"} · task follow-up ${c.taskFollowup.enabled ? c.taskFollowup.at : "off"} · hours ${c.callingFrom}–${c.callingTo}`);
}

const nowMinIST = (now: Date) => hhmmToMin(istClock(now));
const inHours = (c: AiHrConfig, now: Date) => { const m = nowMinIST(now); return m >= hhmmToMin(c.callingFrom) && m <= hhmmToMin(c.callingTo); };
const P2002 = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** A person's expected start and end today: rostered shift, else their own shift start, else Settings. */
export function expectedDay(s: Settings, shift: { start: string; end: string; overnight: boolean } | null, ownStart: string | null | undefined) {
  if (shift) return { start: shift.start, end: shift.end, overnight: shift.overnight, source: "roster" as const };
  const st = ownStart || s.lateAfter, lunch = Math.max(0, hhmmToMin(s.lunchTo) - hhmmToMin(s.lunchFrom));
  return { start: st, end: clock(hhmmToMin(st) + s.workHours * 60 + lunch), overnight: false, source: ownStart ? ("own" as const) : ("settings" as const) };
}

// ── Detection: attendance exceptions for today. Idempotent: each event has a unique key.
export async function detect(now = new Date()) {
  const c = await loadConfig();
  const out = { created: 0, skipped: 0 };
  if (!c.enabled) return out;
  const s = await loadSettings();
  const day = todayISO(now);
  if (!s.checkin || weekend(day, s.weekOff)) return out;
  if (await db.hrHoliday.findUnique({ where: { day: dateOnly(day) } })) return out;
  if (!inHours(c, now)) return out;
  const staff = await db.staffUser.findMany({
    where: { kind: "team", status: "active", deletedAt: null, role: { notIn: ["partner", "super_admin"] } },
    select: { id: true, hr: { select: { role: true, shiftStart: true, joinDate: true, exitDate: true, createdAt: true, presence: true, presenceAt: true } } },
  });
  const ids = staff.filter((u) => u.hr && u.hr.role !== "admin").map((u) => u.id);
  if (!ids.length) return out;
  const d = dateOnly(day);
  const [att, leaves, roster, consents, existing, overdue] = await Promise.all([
    db.hrAttendance.findMany({ where: { staffId: { in: ids }, day: d } }),
    db.hrLeave.findMany({ where: { staffId: { in: ids }, status: "approved", fromDay: { lte: d }, toDay: { gte: d } } }),
    db.hrShiftAssignment.findMany({ where: { staffId: { in: ids }, fromDay: { lte: d }, OR: [{ toDay: null }, { toDay: { gte: d } }] }, orderBy: [{ fromDay: "desc" }, { createdAt: "desc" }], include: { shift: true } }),
    db.aiHrConsent.findMany({ where: { staffId: { in: ids }, status: "stopped" }, select: { staffId: true } }),
    db.aiHrCall.findMany({ where: { staffId: { in: ids }, day: d }, select: { staffId: true, reason: true } }),
    c.taskFollowup.enabled ? db.hrTask.findMany({ where: { assigneeId: { in: ids }, kind: "task", status: "open", due: { lt: d } }, orderBy: [{ due: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, due: true, priority: true, assigneeId: true, byId: true } }) : Promise.resolve([]),
  ]);
  const PRI: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
  const stopped = new Set(consents.map((x) => x.staffId));
  const nowM = nowMinIST(now);
  for (const u of staff) {
    const p = u.hr; if (!p || p.role === "admin") continue;
    if (stopped.has(u.id)) { out.skipped++; continue; }
    if (p.joinDate && isoOf(p.joinDate) > day) continue;
    if (todayISO(p.createdAt) > day) continue;
    if (isFirstDay(p.joinDate, p.createdAt, day)) { out.skipped++; continue; } // a new joiner's first day: no calls while they settle in
    if (p.exitDate && isoOf(p.exitDate) < day) continue;
    if (leaves.some((l) => l.staffId === u.id)) continue; // approved leave (full or half day) covers today
    const a = att.find((x) => x.staffId === u.id);
    const shift = roster.find((r) => r.staffId === u.id)?.shift ?? null;
    const exp = expectedDay(s, shift && !shift.archived ? shift : null, p.shiftStart);
    const startM = hhmmToMin(exp.start), endM = hhmmToMin(exp.end);
    const had = (r: CallReason) => existing.some((x) => x.staffId === u.id && x.reason === r);
    const ctx = { shiftStart: exp.start, shiftEnd: exp.end, source: exp.source };
    let reason: CallReason | null = null;
    let extra: Record<string, unknown> = {};
    if (!a?.inAt && a?.status !== "present") {
      if (c.rules.absent.enabled && nowM >= startM + c.rules.absent.afterMin && !had("late") && !had("absent")) reason = "absent";
      else if (c.rules.late.enabled && nowM >= startM + c.rules.late.afterMin && nowM < startM + (c.rules.absent.enabled ? c.rules.absent.afterMin : 24 * 60) && !had("late")) reason = "late";
    } else if (a?.inAt && !a.outAt && !exp.overnight && c.rules.missing_checkout.enabled && endM > startM && nowM >= endM + c.rules.missing_checkout.afterMin && !had("missing_checkout")) reason = "missing_checkout";
    else if (a?.inAt && !a.outAt) {
      // During the shift (overnight shifts: any time before check-out). Once a day for each.
      const inShift = exp.overnight || endM <= startM || (nowM >= startM && nowM < endM);
      const sinceIn = (now.getTime() - a.inAt.getTime()) / 60_000;
      // Offline: no HRMS page open (presence is refreshed about once a minute while one is) for afterMin minutes. A break they took in the HRMS isn't offline.
      const seen = p.presenceAt && p.presence !== "offline" ? (now.getTime() - p.presenceAt.getTime()) / 60_000 : Infinity;
      const late = overdue.filter((t) => t.assigneeId === u.id).sort((x, y) => (PRI[x.priority] ?? 1) - (PRI[y.priority] ?? 1) || x.due!.getTime() - y.due!.getTime())[0];
      if (c.standup.enabled && inShift && sinceIn >= c.standup.afterMin && !had("standup")) reason = "standup";
      else if (c.rules.offline.enabled && inShift && p.presence !== "break" && sinceIn >= c.rules.offline.afterMin && seen >= c.rules.offline.afterMin && !had("offline")) reason = "offline";
      else if (late && inShift && nowM >= hhmmToMin(c.taskFollowup.at) && !had("task_followup")) { reason = "task_followup"; extra = { task: { id: late.id, title: late.title, due: isoOf(late.due!) }, requestedBy: late.byId }; }
      else if (c.workUpdate.enabled && inShift && nowM >= hhmmToMin(c.workUpdate.at) && !had("work_update")) reason = "work_update";
    }
    if (!reason) continue;
    try {
      await db.aiHrCall.create({ data: { staffId: u.id, reason, day: d, eventKey: `${reason}:${u.id}:${day}`, maxAttempts: c.maxAttempts, nextAttemptAt: now, context: { ...ctx, ...extra } as Prisma.InputJsonValue } });
      out.created++;
    } catch (e) { if (P2002(e)) out.skipped++; else throw e; }
  }
  return out;
}

// ── Dispatch: notify, retry, expire. Durable: everything is in AiHrCall rows; a failed tick is retried by the next one.
export async function dispatch(now = new Date()) {
  const c = await loadConfig();
  const out = { notified: 0, cancelled: 0, noAnswer: 0, idle: 0, emailed: 0 };
  const today = todayISO(now);
  // Calls from earlier days that never started are closed as no answer (attendance is HR's to follow up).
  const stale = await db.aiHrCall.findMany({ where: { status: { in: ["scheduled", "notified"] }, day: { lt: dateOnly(today) }, reason: { not: "overtime" } }, take: 200 });
  for (const call of stale) { await closeNoAnswer(call.id, call.staffId, "The day ended before the employee answered."); out.noAnswer++; }
  // Conversations left open with no activity (the tab was closed, the phone locked) are closed after idleTimeoutMin.
  const idle = await db.aiHrCall.findMany({ where: { status: "in_progress", updatedAt: { lt: new Date(now.getTime() - c.idleTimeoutMin * 60_000) } }, select: { id: true, state: true, context: true }, take: 100 });
  for (const call of idle) { await closeIdle(call); out.idle++; }
  if (!c.enabled) return out;
  const due = await db.aiHrCall.findMany({ where: { status: { in: ["scheduled", "notified"] }, nextAttemptAt: { lte: now } }, orderBy: { nextAttemptAt: "asc" }, take: 100 });
  for (const call of due) {
    if ((await db.aiHrConsent.findUnique({ where: { staffId: call.staffId } }))?.status === "stopped") {
      await db.aiHrCall.update({ where: { id: call.id }, data: { status: "suppressed", suppressReason: "Employee switched AI conversations off.", nextAttemptAt: null } });
      out.cancelled++; continue;
    }
    // The situation may have resolved itself: checked in, checked out, leave approved.
    const why = await stillNeeded(call);
    if (why) { await db.aiHrCall.update({ where: { id: call.id }, data: { status: "cancelled", suppressReason: why, nextAttemptAt: null } }); out.cancelled++; continue; }
    // Rang earlier and nobody answered: an email tells them Naina called and how to call her back (once per call).
    if (call.status === "notified" && call.attempts > 0 && c.missedCallEmail) { if (await missedCallEmail(call)) out.emailed++; }
    if (call.attempts >= call.maxAttempts) { await closeNoAnswer(call.id, call.staffId, `No answer after ${call.attempts} attempt(s).`); out.noAnswer++; continue; }
    if (!inHours(c, now)) continue;
    const n = call.attempts + 1;
    const text = notifyText(call.reason as CallReason, n);
    await notify([call.staffId], text, "aicall");
    // Rings the employee's phone or laptop too, even with the HRMS closed (free browser push, if they turned it on).
    await pushTo(call.staffId, { title: "📞 Naina is calling", body: `About ${CALL_ABOUT[call.reason as CallReason] ?? "a quick question"}. Tap to answer in the HRMS.`, url: "/staff/hrms/chat?c=naina", tag: `naina-${call.id}` }).catch((e) => log.warn("naina push failed", { err: e instanceof Error ? e.message : String(e) }));
    await db.$transaction([
      db.aiHrCall.update({ where: { id: call.id }, data: { status: "notified", attempts: n, nextAttemptAt: new Date(now.getTime() + c.retryGapMin * 60_000) } }),
      db.aiHrCallAttempt.create({ data: { callId: call.id, n, outcome: "notified", detail: "HRMS notification" } }),
    ]);
    out.notified++;
  }
  return out;
}
const CALL_ABOUT: Record<CallReason, string> = { late: "today's check-in", absent: "today's attendance", missing_checkout: "today's check-out", overtime: "an overtime request", manual: "a follow-up from HR", offline: "being offline in the HRMS", work_update: "a quick update on today's work", standup: "today's plan (morning stand-up)", task_followup: "an overdue task" };
const notifyText = (r: CallReason, n: number) => {
  const what: Record<CallReason, string> = { late: "your check-in today", absent: "today's attendance", missing_checkout: "today's check-out", overtime: "an overtime request from your manager", manual: "a follow-up from HR", offline: "you being offline in the HRMS for a while", work_update: "a short update on today's work", standup: "your plan for today", task_followup: "an overdue task" };
  return `${n > 1 ? "Reminder: " : ""}Naina, Medoro HR's AI assistant, would like a quick word about ${what[r]}. Answer her call or open Chats → Naina (voice or text), or ask for HR.`;
};
async function stillNeeded(call: { staffId: string; reason: string; day: Date; context?: Prisma.JsonValue }): Promise<string> {
  if (call.reason === "overtime" || call.reason === "manual") return "";
  const a = await db.hrAttendance.findUnique({ where: { staffId_day: { staffId: call.staffId, day: call.day } } });
  if ((call.reason === "offline" || call.reason === "work_update" || call.reason === "standup" || call.reason === "task_followup") && a?.outAt) return "The employee checked out.";
  if (call.reason === "task_followup") {
    const id = ((call as { context?: Prisma.JsonValue }).context as { task?: { id?: string } } | null)?.task?.id;
    const t = id ? await db.hrTask.findUnique({ where: { id }, select: { status: true } }) : null;
    if (!t || t.status === "done") return "The task was finished meanwhile.";
  }
  if ((call.reason === "late" || call.reason === "absent") && (a?.inAt || a?.status === "present")) return "The employee checked in.";
  if (call.reason === "missing_checkout" && a?.outAt) return "The employee checked out.";
  if (await db.hrLeave.findFirst({ where: { staffId: call.staffId, status: "approved", fromDay: { lte: call.day }, toDay: { gte: call.day } } })) return "Leave was approved for the day.";
  return "";
}
/** "Naina called you, call her back": one email per call, to the employee's own address, when email is set up. */
async function missedCallEmail(call: { id: string; staffId: string; reason: string }): Promise<boolean> {
  if (!mailEnabled()) return false;
  if (await db.aiHrCallAttempt.findFirst({ where: { callId: call.id, outcome: "emailed" }, select: { id: true } })) return false;
  const u = await db.staffUser.findUnique({ where: { id: call.staffId }, select: { name: true, email: true } });
  if (!u?.email) return false;
  // Recorded before sending: a failed send isn't retried, so nobody gets the same email twice.
  await db.aiHrCallAttempt.create({ data: { callId: call.id, n: 0, outcome: "emailed", detail: "Missed-call email" } });
  const org = (await loadSettings()).company.name || "Medoro";
  return sendMail({ to: u.email, ...nainaMissedCallMail({ name: u.name, org, about: CALL_ABOUT[call.reason as CallReason] ?? "a quick question" }) }).then(() => true).catch((e) => {
    log.warn("naina missed-call mail failed", { err: e instanceof Error ? e.message : String(e) }); return false;
  });
}
async function closeNoAnswer(callId: string, staffId: string, detail: string) {
  await db.$transaction([
    db.aiHrCall.update({ where: { id: callId }, data: { status: "no_answer", nextAttemptAt: null, endedAt: new Date() } }),
    db.aiHrCallAttempt.create({ data: { callId, n: 0, outcome: "no_answer", detail } }),
    db.aiHrAction.create({ data: { callId, staffId, kind: "hr_followup", payload: { detail: `No answer to the AI conversation. ${detail}` } } }),
  ]);
}

/** The scheduler job (every minute: /api/cron/minute, or the self-hosted tick). */
export async function aiHrTick(now = new Date(), daily = false) {
  try {
    const d = await detect(now);
    const p = await dispatch(now);
    if (daily) await retentionSweep(now);
    await weeklyDigest(now).catch((e) => log.error("ai-hr weekly digest failed", { err: e }));
    if ((await loadConfig()).enabled) await firstDayTick(now); // new joiners: nudges, congratulations, stuck alert, day summary
    return { ...d, ...p };
  } catch (e) { log.error("ai-hr tick failed", { err: e }); return null; }
}

/**
 * Free scheduling: every HRMS page view may run the AI job, at most once a minute across all servers (an atomic claim
 * on one HrSetting row), after the response is sent. With the free GitHub Actions workflow (every 5 minutes) and
 * Vercel's daily cron, no paid scheduler is needed. Returns whether this call ran it.
 */
let lastTry = 0;
/** From the ring check every HRMS tab makes: tries the AI job at most every 30 s per server (the claim below decides). */
export async function maybeTickFromRing(now = new Date()) {
  if (now.getTime() - lastTry < 30_000) return false;
  lastTry = now.getTime();
  return maybeTick(now);
}
export async function maybeTick(now = new Date()): Promise<boolean> {
  const claimed = await db.$queryRaw<{ key: string }[]>`
    INSERT INTO "HrSetting" (key, value) VALUES ('aiHrTick', jsonb_build_object('at', ${now.toISOString()}::text))
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
    WHERE ("HrSetting".value->>'at')::timestamptz < ${new Date(now.getTime() - 55_000).toISOString()}::timestamptz
    RETURNING key`;
  if (!claimed.length) return false;
  await aiHrTick(now);
  return true;
}

// ── Overtime and manual conversations raised by a person
const otInput = z.object({ staffId: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the date."), hours: z.coerce.number().min(0.5, "At least half an hour.").max(8, "At most 8 hours."), from: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/).default(""), reason: z.string().trim().min(3, "Say what the overtime is for.").max(120) });
export async function requestOvertime(me: Me, raw: z.input<typeof otInput>) {
  const i = otInput.parse(raw);
  const c = await loadConfig();
  if (!c.enabled || !c.rules.overtime.enabled) throw new UserError("AI overtime conversations are switched off in AI HR Assistant settings.");
  const mgr = (await db.hrProfile.findUnique({ where: { staffId: i.staffId }, select: { managerId: true } }))?.managerId;
  if (mgr !== me.id) need(me, "attendance"); // the person's reporting manager, or Attendance & leave
  if (i.staffId === me.id) throw new UserError("You can't raise overtime for yourself.");
  if (i.date < todayISO()) throw new UserError("Overtime is for today or a later day.");
  const u = await db.staffUser.findUnique({ where: { id: i.staffId }, select: { status: true, kind: true } });
  if (!u || u.status !== "active" || u.kind !== "team") throw new UserError("Choose an active employee.");
  if ((await db.aiHrConsent.findUnique({ where: { staffId: i.staffId } }))?.status === "stopped") throw new UserError("This employee switched AI conversations off. Ask them directly.");
  const call = await db.aiHrCall.create({ data: { staffId: i.staffId, reason: "overtime", day: dateOnly(i.date), eventKey: `overtime:${i.staffId}:${i.date}:${randomUUID()}`, maxAttempts: c.maxAttempts, nextAttemptAt: new Date(), createdBy: me.id, context: { overtime: { date: i.date, hours: i.hours, from: i.from || undefined, why: i.reason }, requestedBy: me.id } } });
  await audit(me, "AI overtime request raised", `${i.staffId} · ${i.date} · ${i.hours}h · ${i.reason}`);
  return call.id;
}
export async function startManualCall(me: Me, staffId: string, topic: string) {
  need(me, "attendance");
  const t = z.string().trim().min(3, "Say what the follow-up is about.").max(120).parse(topic);
  if ((await db.aiHrConsent.findUnique({ where: { staffId } }))?.status === "stopped") throw new UserError("This employee switched AI conversations off.");
  const c = await loadConfig();
  const call = await db.aiHrCall.create({ data: { staffId, reason: "manual", day: dateOnly(todayISO()), eventKey: `manual:${staffId}:${randomUUID()}`, maxAttempts: c.maxAttempts, nextAttemptAt: new Date(), createdBy: me.id, context: { topic: t } } });
  await audit(me, "AI follow-up conversation raised", `${staffId} · ${t}`);
  return call.id;
}

/** HR (or the person's reporting manager) asks Naina to call for a work update now: one person, or everyone checked in. */
export async function requestWorkUpdate(me: Me, staffId: string) {
  const c = await loadConfig();
  if (!c.enabled) throw new UserError("Naina's conversations are switched off in AI HR Assistant settings.");
  const day = todayISO(), d = dateOnly(day);
  let ids: string[];
  if (staffId === "all") {
    need(me, "attendance");
    const inNow = (await db.hrAttendance.findMany({ where: { day: d, inAt: { not: null }, outAt: null }, select: { staffId: true } })).map((a) => a.staffId);
    ids = (await db.staffUser.findMany({ where: { id: { in: inNow }, status: "active", kind: "team", deletedAt: null, role: { notIn: ["partner", "super_admin"] } }, select: { id: true } })).map((u) => u.id).filter((x) => x !== me.id);
    if (!ids.length) throw new UserError("Nobody is checked in right now.");
  } else {
    const mgr = (await db.hrProfile.findUnique({ where: { staffId }, select: { managerId: true } }))?.managerId;
    if (mgr !== me.id) need(me, "attendance");
    if (staffId === me.id) throw new UserError("You can't ask yourself for a work update.");
    const u = await db.staffUser.findUnique({ where: { id: staffId }, select: { status: true, kind: true } });
    if (!u || u.status !== "active" || u.kind !== "team") throw new UserError("Choose an active employee.");
    ids = [staffId];
  }
  const stopped = new Set((await db.aiHrConsent.findMany({ where: { staffId: { in: ids }, status: "stopped" }, select: { staffId: true } })).map((x) => x.staffId));
  const busy = new Set((await db.aiHrCall.findMany({ where: { staffId: { in: ids }, reason: "work_update", status: { in: OPEN } }, select: { staffId: true } })).map((x) => x.staffId));
  if (ids.length === 1 && stopped.has(ids[0])) throw new UserError("This employee switched AI conversations off. Ask them directly.");
  if (ids.length === 1 && busy.has(ids[0])) throw new UserError("Naina is already asking this employee for an update.");
  const todo = ids.filter((x) => !stopped.has(x) && !busy.has(x));
  await db.aiHrCall.createMany({ data: todo.map((id) => ({ staffId: id, reason: "work_update", day: d, eventKey: `work_update:${id}:${randomUUID()}`, maxAttempts: c.maxAttempts, nextAttemptAt: new Date(), createdBy: me.id, context: { requestedBy: me.id } })) });
  await audit(me, "AI work update requested", `${staffId === "all" ? `everyone checked in (${todo.length})` : staffId}`);
  return todo.length;
}

// ── Knowledge: approved records in the database, plus live organisation facts. Never invented.
export async function ensureKnowledge() {
  if (await db.aiHrKnowledgeDoc.count({ where: { scope: "product" } })) return;
  const docs = productDocs();
  await db.aiHrKnowledgeDoc.createMany({ data: docs.map((d) => ({ docKey: d.key, version: 1, scope: "product", kind: d.key.startsWith("screen.") ? "module" : d.key.startsWith("faq.") ? "faq" : "rule", title: d.title, body: d.body, source: d.source, status: "approved", createdBy: "system", approvedBy: "system", approvedAt: new Date() })), skipDuplicates: true });
}
let indexCache: { at: number; index: Index } | null = null;
export const invalidateKnowledge = () => { indexCache = null; };
/** Organisation facts from live records: Settings, holidays and published policies. */
export async function organisationDocs(): Promise<KDoc[]> {
  const s = await loadSettings(), today = todayISO();
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const hols = await db.hrHoliday.findMany({ where: { day: { gte: dateOnly(today), lte: dateOnly(addDays(today, 365)) } }, orderBy: { day: "asc" }, take: 20 });
  const policies = await db.hrPolicy.findMany({ where: { archivedAt: null }, select: { title: true, category: true, body: true } });
  const org: KDoc[] = [
    { key: "org.hours", title: "Working hours and late time", scope: "organisation", source: "Settings (live)", body: `Check-in is ${s.checkin ? "on" : "off"}. A check-in after ${s.lateAfter} counts as late unless you are rostered on a shift. The working day expects ${s.workHours} hours plus lunch from ${s.lunchFrom} to ${s.lunchTo}.` },
    { key: "org.weekoff", title: "Weekly off days", scope: "organisation", source: "Settings (live)", body: `The weekly days off are ${s.weekOff.map((d) => days[d]).join(" and ") || "none"}.` },
    { key: "org.leave", title: "Leave policy per year", scope: "organisation", source: "Settings (live)", body: `Leave each year: ${Object.entries(s.leave).map(([k, v]) => `${v} days of ${k} leave`).join(", ")}. Unused privilege leave carries forward up to ${s.carryForward} days.` },
    { key: "org.holidays", title: "Upcoming holidays", scope: "organisation", source: "Calendar (live)", body: hols.length ? `Next holidays: ${hols.map((h) => `${h.name} on ${isoOf(h.day)}`).join(", ")}.` : "No upcoming holidays are listed in the calendar yet." },
    ...policies.flatMap(passages).map((p, i) => ({ key: `org.policy.${i}`, title: p.policy, body: p.text, source: `Company policy: ${p.policy}`, scope: "organisation" as const })),
  ];
  return org;
}
export async function knowledgeIndex(): Promise<Index> {
  if (indexCache && Date.now() - indexCache.at < 60_000) return indexCache.index;
  await ensureKnowledge();
  const rows = await db.aiHrKnowledgeDoc.findMany({ where: { status: "approved", OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: new Date() } }] } });
  const docs: KDoc[] = rows.map((r) => ({ key: r.docKey, title: r.title, body: r.body, source: r.source, scope: r.scope as KDoc["scope"], version: r.version }));
  const index = new Index([...docs, ...(await organisationDocs())]);
  indexCache = { at: Date.now(), index };
  return index;
}

const kInput = z.object({ docKey: z.string().trim().max(80).default(""), title: z.string().trim().min(3, "Give the record a title.").max(120), body: z.string().trim().min(20, "Write at least a sentence.").max(4000), scope: z.enum(["product", "organisation"]), kind: z.enum(["module", "policy", "faq", "procedure", "rule"]), source: z.string().trim().min(2, "Say where this comes from.").max(160), effectiveFrom: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/).default("") });
/** A new version of a record, as a draft. Nothing is used in conversations until it is approved. */
export async function saveKnowledgeDraft(me: Me, raw: z.input<typeof kInput>) {
  need(me, "employees");
  const i = kInput.parse(raw);
  const docKey = i.docKey || `hr.${i.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 50)}-${Date.now().toString(36)}`;
  const last = await db.aiHrKnowledgeDoc.findFirst({ where: { docKey }, orderBy: { version: "desc" } });
  const row = await db.aiHrKnowledgeDoc.create({ data: { docKey, version: (last?.version ?? 0) + 1, scope: i.scope, kind: i.kind, title: i.title, body: i.body, source: i.source, effectiveFrom: i.effectiveFrom ? dateOnly(i.effectiveFrom) : null, status: "draft", createdBy: me.id } });
  await audit(me, "AI knowledge draft saved", `${docKey} v${row.version}`);
  return row.id;
}
/** Approves a version: it replaces the record's current approved version (kept as archived for rollback). */
export async function approveKnowledge(me: Me, id: string) {
  need(me, "employees");
  const row = await db.aiHrKnowledgeDoc.findUnique({ where: { id } });
  if (!row) throw new UserError("Record not found.");
  if (row.createdBy === me.id && me.role !== "admin") throw new UserError("Someone else has to approve a record you wrote.");
  await db.$transaction([
    db.aiHrKnowledgeDoc.updateMany({ where: { docKey: row.docKey, status: "approved", id: { not: id } }, data: { status: "archived" } }),
    db.aiHrKnowledgeDoc.update({ where: { id }, data: { status: "approved", approvedBy: me.id, approvedAt: new Date() } }),
  ]);
  invalidateKnowledge();
  await audit(me, "AI knowledge approved", `${row.docKey} v${row.version}`);
}
/** Rolls a record back to an earlier version, or archives it entirely (version 0). */
export async function rollbackKnowledge(me: Me, docKey: string, version: number) {
  need(me, "employees");
  if (version === 0) {
    await db.aiHrKnowledgeDoc.updateMany({ where: { docKey, status: "approved" }, data: { status: "archived" } });
  } else {
    const row = await db.aiHrKnowledgeDoc.findUnique({ where: { docKey_version: { docKey, version } } });
    if (!row) throw new UserError("That version doesn't exist.");
    await db.$transaction([
      db.aiHrKnowledgeDoc.updateMany({ where: { docKey, status: "approved" }, data: { status: "archived" } }),
      db.aiHrKnowledgeDoc.update({ where: { id: row.id }, data: { status: "approved", approvedBy: me.id, approvedAt: new Date() } }),
    ]);
  }
  invalidateKnowledge();
  await audit(me, "AI knowledge rolled back", `${docKey} → ${version ? "v" + version : "withdrawn"}`);
}
export async function knowledgeAdmin(me: Me, q = "") {
  need(me, "employees");
  await ensureKnowledge();
  const where: Prisma.AiHrKnowledgeDocWhereInput = q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { body: { contains: q, mode: "insensitive" } }] } : {};
  const [rows, counts] = await Promise.all([
    db.aiHrKnowledgeDoc.findMany({ where, orderBy: [{ status: "asc" }, { updatedAt: "desc" }], take: 150 }),
    db.aiHrKnowledgeDoc.groupBy({ by: ["status", "scope"], _count: { _all: true } }),
  ]);
  const org = await organisationDocs();
  return {
    rows: rows.map((r) => ({ id: r.id, docKey: r.docKey, version: r.version, scope: r.scope, kind: r.kind, title: r.title, body: r.body, source: r.source, status: r.status, effectiveFrom: r.effectiveFrom ? isoOf(r.effectiveFrom) : "", createdBy: r.createdBy, approvedAt: r.approvedAt?.toISOString() ?? null, updatedAt: r.updatedAt.toISOString() })),
    counts: counts.map((c) => ({ status: c.status, scope: c.scope, n: c._count._all })),
    live: org.map((d) => ({ title: d.title, body: d.body, source: d.source })),
  };
}
export async function testRetrieval(me: Me, question: string) {
  need(me, "employees");
  const q = z.string().trim().min(3).max(300).parse(question);
  const idx = await knowledgeIndex();
  const hits = idx.search(q, 5);
  const answer = kbFrom(idx)(q, "hinglish");
  return { hits: hits.map((h) => ({ title: h.doc.title, source: h.doc.source, scope: h.doc.scope, score: Math.round(h.score * 100) / 100, coverage: Math.round(h.coverage * 100), passage: h.passage })), answer };
}

// ── Vocabulary HR teaches the assistant (HrSetting key "aiHrVocabulary")
const wordInput = z.object({
  phrase: z.string().trim().min(2, "Write the word or phrase.").max(60, "Keep it under 60 characters."),
  intent: z.enum(TEACHABLE_INTENTS as [string, ...string[]]).optional(),
  reason: z.enum(REASONS).optional(),
}).refine((w) => !!w.intent || !!w.reason, { message: "Choose what it means." });
let vocabCache: { at: number; words: CustomWord[] } | null = null;
export async function loadVocabulary(): Promise<CustomWord[]> {
  if (vocabCache && Date.now() - vocabCache.at < 60_000) return vocabCache.words;
  const v = (await db.hrSetting.findUnique({ where: { key: "aiHrVocabulary" } }))?.value;
  const words = (Array.isArray(v) ? v : []).flatMap((x) => { const r = wordInput.safeParse(x); return r.success ? [r.data as CustomWord] : []; });
  vocabCache = { at: Date.now(), words };
  return words;
}
export async function vocabularyAdmin(me: Me) { need(me, "attendance"); return loadVocabulary(); }
export async function addWord(me: Me, raw: z.input<typeof wordInput>) {
  need(me, "attendance");
  const w = wordInput.parse(raw) as CustomWord;
  w.phrase = normalise(w.phrase);
  const words = await loadVocabulary();
  if (words.length >= 300) throw new UserError("That's 300 words already. Remove some first.");
  if (words.some((x) => x.phrase === w.phrase)) throw new UserError("That phrase is already taught. Remove it first to change its meaning.");
  const next = [...words, w];
  await db.hrSetting.upsert({ where: { key: "aiHrVocabulary" }, update: { value: next }, create: { key: "aiHrVocabulary", value: next } });
  vocabCache = null;
  await audit(me, "AI vocabulary added", `"${w.phrase}" → ${[w.intent, w.reason].filter(Boolean).join(" / ")}`);
}
export async function removeWord(me: Me, phrase: string) {
  need(me, "attendance");
  const next = (await loadVocabulary()).filter((x) => x.phrase !== phrase);
  await db.hrSetting.upsert({ where: { key: "aiHrVocabulary" }, update: { value: next }, create: { key: "aiHrVocabulary", value: next } });
  vocabCache = null;
  await audit(me, "AI vocabulary removed", `"${phrase}"`);
}

// ── Answers the assistant didn't understand: HR reviews them and teaches a meaning, or dismisses them.
const DISMISSED = "aiHrUnclearDismissed";
async function dismissedTurns(): Promise<string[]> {
  const v = (await db.hrSetting.findUnique({ where: { key: DISMISSED } }))?.value;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}
/** Employee answers whose meaning wasn't recognised (within the transcript retention period), newest first. Opening them is audited. */
export async function unclearAnswers(me: Me) {
  need(me, "attendance");
  const [hidden, vocabulary] = await Promise.all([dismissedTurns(), loadVocabulary()]);
  const rows = await db.aiHrTurn.findMany({
    where: { who: "employee", intent: "unknown", ...(hidden.length ? { id: { notIn: hidden } } : {}) },
    orderBy: { at: "desc" }, take: 100,
    include: { call: { select: { id: true, reason: true, day: true, staff: { select: { name: true, empNo: true } } } } },
  });
  if (rows.length) await audit(me, "AI unclear answers opened", `${rows.length} answers`);
  return rows.map((t) => {
    const text = openText(t.textSealed);
    // With the words HR has taught since, would the assistant understand it now?
    const now = understand(text, 600, { reason: t.call.reason, custom: vocabulary }).primary;
    return { id: t.id, callId: t.call.id, at: t.at.toISOString(), text, reason: t.call.reason, day: isoOf(t.call.day), name: t.call.staff.name, empNo: t.call.staff.empNo, now: now === "unknown" ? "" : now };
  });
}
export async function dismissUnclear(me: Me, turnId: string) {
  need(me, "attendance");
  const t = await db.aiHrTurn.findUnique({ where: { id: turnId }, select: { id: true, who: true } });
  if (!t || t.who !== "employee") throw new UserError("That answer is no longer kept.");
  const known = new Set(await db.aiHrTurn.findMany({ where: { id: { in: [...(await dismissedTurns()), turnId] } }, select: { id: true } }).then((r) => r.map((x) => x.id)));
  const next = [...known].slice(-2000); // turns deleted by retention drop out of the list
  await db.hrSetting.upsert({ where: { key: DISMISSED }, update: { value: next }, create: { key: DISMISSED, value: next } });
}
/** Teaches a phrase from an unclear answer and takes the answer off the list. */
export async function teachFromUnclear(me: Me, turnId: string, raw: z.input<typeof wordInput>) {
  await addWord(me, raw);
  await dismissUnclear(me, turnId);
}

// ── Weekly summary email to HR (Attendance & leave holders), once a week from Monday, counted from database rows.
let digestSentFor = "";
/** Counts for the seven days before `now` (the summary passes Monday 00:00 India time, so it covers last Monday to Sunday). */
export async function digestStats(now = new Date()): Promise<DigestStats> {
  const since = new Date(now.getTime() - 7 * 86400_000);
  const [calls, resp, opened, open, urgent, unclear] = await Promise.all([
    db.aiHrCall.groupBy({ by: ["reason", "status"], where: { createdAt: { gte: since, lt: now } }, _count: { _all: true } }),
    db.aiHrCallResponse.findMany({ where: { createdAt: { gte: since, lt: now } }, select: { employeeResponse: true, overtimeResponse: true, humanEscalationRequired: true, employeeRequestedStop: true } }),
    db.aiHrAction.count({ where: { createdAt: { gte: since, lt: now } } }),
    db.aiHrAction.count({ where: { status: "open" } }),
    db.aiHrAction.count({ where: { status: "open", priority: "urgent" } }),
    db.aiHrTurn.count({ where: { who: "employee", intent: "unknown", at: { gte: since, lt: now } } }),
  ]);
  const sum = (f: (c: (typeof calls)[number]) => boolean) => calls.filter(f).reduce((a, c) => a + c._count._all, 0);
  return {
    conversations: sum(() => true), completed: sum((c) => c.status === "completed"), noAnswer: sum((c) => c.status === "no_answer"),
    byReason: { late: sum((c) => c.reason === "late"), absent: sum((c) => c.reason === "absent"), missing_checkout: sum((c) => c.reason === "missing_checkout"), overtime: sum((c) => c.reason === "overtime"), manual: sum((c) => c.reason === "manual") },
    coming: resp.filter((r) => r.employeeResponse === "coming").length, absent: resp.filter((r) => r.employeeResponse === "absent").length,
    otAccepted: resp.filter((r) => r.overtimeResponse === "accepted").length, otRejected: resp.filter((r) => r.overtimeResponse === "rejected").length,
    escalations: resp.filter((r) => r.humanEscalationRequired).length, stops: resp.filter((r) => r.employeeRequestedStop).length,
    actionsRaised: opened, openActions: open, urgentOpen: urgent, unclear,
  };
}
/** Sends the weekly summary once per week (an atomic claim on one HrSetting row, so several servers send it once). */
export async function weeklyDigest(now = new Date()): Promise<number> {
  const week = digestWeek(now);
  if (digestSentFor === week) return 0;
  const cfg = await loadConfig();
  if (!cfg.enabled || !cfg.weeklyDigest || !mailEnabled()) return 0;
  const claimed = await db.$queryRaw<{ key: string }[]>`
    INSERT INTO "HrSetting" (key, value) VALUES ('aiHrDigest', jsonb_build_object('week', ${week}::text))
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE "HrSetting".value->>'week' IS DISTINCT FROM ${week}::text
    RETURNING key`;
  digestSentFor = week;
  if (!claimed.length) return 0;
  const ids = await holders("attendance");
  const people = await db.staffUser.findMany({ where: { id: { in: ids } }, select: { name: true, email: true } });
  const stats = await digestStats(new Date(`${week}T00:00:00+05:30`));
  const org = (await loadSettings()).company.name || "Medoro";
  let sent = 0;
  for (const p of people) {
    if (!p.email) continue;
    const ok = await sendMail({ to: p.email, ...aiHrDigestMail({ name: p.name, org, week, stats }) }).then(() => true).catch((e) => { log.warn("ai-hr digest mail failed", { err: e instanceof Error ? e.message : String(e) }); return false; });
    if (ok) sent++;
  }
  log.info("ai-hr weekly digest", { week, recipients: sent });
  return sent;
}

// ── The conversation, for the employee it belongs to
async function ownCall(me: Me, id: string) {
  const call = await db.aiHrCall.findUnique({ where: { id }, include: { staff: { select: { name: true } } } });
  if (!call || call.staffId !== me.id) throw new UserError("This conversation isn't yours or no longer exists.");
  return call;
}
async function ctxFor(call: { reason: string; context: Prisma.JsonValue; staff: { name: string }; staffId?: string }, cfg: AiHrConfig): Promise<Ctx> {
  const cx = (call.context ?? {}) as { shiftStart?: string; shiftEnd?: string; overtime?: Ctx["overtime"]; topic?: string; task?: { title: string; due: string } };
  const idx = await knowledgeIndex();
  const today = todayISO();
  // In a chat they start, Naina can tell them their own open tasks (theirs only).
  const tasks = call.reason === "manual" && call.staffId ? (await db.hrTask.findMany({ where: { assigneeId: call.staffId, kind: "task", status: "open" }, orderBy: [{ due: "asc" }, { createdAt: "asc" }], take: 20, select: { title: true, due: true, priority: true } }))
    .map((t) => ({ title: t.title.slice(0, 80), due: t.due ? isoOf(t.due) : null, overdue: !!t.due && isoOf(t.due) < today, priority: t.priority })) : undefined;
  return { name: call.staff.name.trim().split(/\s+/)[0], nowMin: nowMinIST(new Date()), today, shiftStart: cx.shiftStart, shiftEnd: cx.shiftEnd, overtime: cx.overtime, topic: cx.topic, task: cx.task ? { title: cx.task.title.slice(0, 80), due: cx.task.due } : undefined, tasks, retentionDays: cfg.retentionDays, kb: kbFrom(idx), vocabulary: await loadVocabulary() };
}
const sealText = (t: string) => new Uint8Array(seal(t));
/** The conversation state, with the spoken (Devanagari) form of Naina's last line, so a call that joins later can say it. */
const withSpeech = (st: State, speech?: string) => ({ ...st, ...(speech !== undefined ? { lastSpeech: speech.slice(0, 1500) } : {}) }) as unknown as Prisma.InputJsonValue;
const openText = (b: Uint8Array) => unseal(b).toString("utf8");

/** The AI host's health, remembered for 30 s (the call screens ask often; the host shouldn't be asked each time). */
let healthMemo: { at: number; h: Awaited<ReturnType<typeof ai.health>> } | null = null;
async function cachedHealth() {
  if (healthMemo && Date.now() - healthMemo.at < 30_000) return healthMemo.h;
  const h = await ai.health();
  healthMemo = { at: Date.now(), h };
  return h;
}
export async function myCalls(me: Me) {
  const cfg = await loadConfig();
  // The AI host is asked about only when it does something here (Google's voice needs no health check).
  const usesHost = !!ai.serviceConfig() && (cfg.speech === "server" || cfg.voiceFrom === "server");
  const [calls, consent, h] = await Promise.all([
    db.aiHrCall.findMany({ where: { staffId: me.id }, orderBy: { createdAt: "desc" }, take: 15, include: { response: { select: { summary: true } } } }),
    db.aiHrConsent.findUnique({ where: { staffId: me.id } }), usesHost ? cachedHealth() : Promise.resolve(null),
  ]);
  return {
    open: calls.filter((c) => ["scheduled", "notified", "in_progress"].includes(c.status)).map((c) => ({ id: c.id, reason: c.reason, day: isoOf(c.day), status: c.status })),
    past: calls.filter((c) => !["scheduled", "notified", "in_progress"].includes(c.status)).map((c) => ({ id: c.id, reason: c.reason, day: isoOf(c.day), status: c.status, summary: c.response?.summary ?? "" })),
    allowed: consent?.status !== "stopped", enabled: cfg.enabled,
    speech: cfg.speech, sttModel: cfg.sttModel, modelSource: cfg.modelSource, recognizer: cfg.recognizer,
    // Server speech only when the AI host answers; browser speech needs nothing from the server.
    voice: cfg.speech === "browser" || (cfg.speech === "server" && !!h?.reachable && h.stt?.ok !== false),
    /** Medoro's own voice is speaking (the AI host answers): the browser asks the server for audio with each reply. */
    serverVoice: cfg.speech !== "off" && ((cfg.voiceFrom === "google" && cfg.speech === "browser" && googleConfigured()) || ((cfg.speech === "server" || cfg.voiceFrom === "server") && !!h?.reachable && h.tts?.ok !== false)),
    tts: cfg.speech === "server" ? !!h?.reachable && h.tts?.ok !== false : cfg.speech === "browser",
    retentionDays: cfg.retentionDays,
  };
}

async function maybeSpeak(text: string, cfg: AiHrConfig): Promise<{ audio: string; mime: string; ms: number; rest?: string } | null> {
  const google = cfg.speech === "browser" && cfg.voiceFrom === "google";
  if (cfg.speech === "off" || !text || (google ? !googleConfigured() : (cfg.speech !== "server" && cfg.voiceFrom !== "server") || !ai.serviceConfig())) return null;
  // Naina starts talking sooner: only the first sentence is made now; the browser asks for the rest while she speaks.
  const parts = text.split(/(?<=[।.!?])\s+/).filter(Boolean);
  const first = parts.length > 1 && text.length > 70 ? parts[0] : text, rest = first === text ? "" : text.slice(first.length).trim();
  if (google) { const g = await googleSpeak(first, cfg.googleVoice, cfg.googleMonthlyChars); return g ? { ...g, ...(rest ? { rest } : {}) } : null; }
  try { return { ...(await ai.speak(first, { voice: cfg.kokoroVoice, speed: cfg.speakingSpeed })), ...(rest ? { rest } : {}) }; } catch (e) { log.warn("ai-hr tts failed", { err: e instanceof Error ? e.message : String(e) }); return null; }
}
/**
 * The next part of a reply's audio, for the employee whose conversation it is: again one sentence, with what remains as
 * `rest`, so a long reply is made sentence by sentence while she speaks (a self-hosted CPU voice never gets one long job).
 */
export async function speakRest(me: Me, id: string, text: string) {
  await enforce("aiHrTurn", `hrms:${me.id}`);
  await ownCall(me, id);
  return maybeSpeak(String(text).slice(0, 1500), await loadConfig());
}

/** Starts (or resumes) a conversation: the assistant's opening line. */
export async function beginCall(me: Me, id: string, opts: { speak?: boolean } = {}) {
  const call = await ownCall(me, id);
  const cfg = await loadConfig();
  if (!["scheduled", "notified", "in_progress"].includes(call.status)) throw new UserError("This conversation has ended.");
  if (call.status === "in_progress") {
    // Joining a conversation already open (a chat, or a call answered again): Naina repeats her last line aloud.
    const turns = (await db.aiHrTurn.findMany({ where: { callId: id }, orderBy: { seq: "asc" } })).map((t) => ({ who: t.who as "ai" | "employee", text: openText(t.textSealed) }));
    const st = call.state as unknown as State & { lastSpeech?: string };
    const last = turns.at(-1)?.who === "ai" ? turns.at(-1)!.text : "";
    const speech = last ? st.lastSpeech || last : "";
    const audio = opts.speak && speech ? await maybeSpeak(speech, cfg) : null;
    return { turns, done: false, audio, speech, lang: st.lang ?? "hinglish" };
  }
  const t = start(call.reason as CallReason, await ctxFor(call, cfg), cfg.defaultLang);
  const audio = opts.speak ? await maybeSpeak(t.speech || t.reply, cfg) : null;
  await db.$transaction([
    db.aiHrCall.update({ where: { id }, data: { status: "in_progress", startedAt: new Date(), state: withSpeech(t.state, t.speech), nextAttemptAt: null } }),
    db.aiHrTurn.create({ data: { callId: id, seq: 0, who: "ai", textSealed: sealText(t.reply), lang: t.state.lang, ttsMs: audio?.ms ?? null } }),
    db.aiHrCallAttempt.create({ data: { callId: id, n: call.attempts, outcome: "answered", detail: "opened in the HRMS" } }),
  ]);
  return { turns: [{ who: "ai" as const, text: t.reply }], done: false, audio, speech: t.speech ?? t.reply, lang: t.state.lang };
}

// ── Naina in Chats: the employee's one-to-one thread with the assistant, her in-app "call", and chats they start.
const OPEN = ["scheduled", "notified", "in_progress"];
const GREETING = /^\s*(hi+|hello+|hey+|namaste|namaskar|haan|ha|ok|okay|नमस्ते|हाय)\s*[!.]*\s*$/i;
/** What Chats needs to show Naina: whether she's available, the voice settings, and any conversation waiting. */
export async function nainaInfo(me: Me) {
  const cfg = await loadConfig();
  if (!cfg.enabled) return null;
  const v = await myCalls(me);
  const open = await db.aiHrCall.findFirst({ where: { staffId: me.id, status: { in: OPEN } }, orderBy: { createdAt: "desc" }, select: { id: true, reason: true, status: true, context: true } });
  return { voice: v.voice, tts: v.tts || v.serverVoice, serverVoice: v.serverVoice, speech: v.speech, sttModel: v.sttModel, modelSource: v.modelSource, recognizer: v.recognizer, allowed: v.allowed, open: open ? { id: open.id, reason: open.reason, status: open.status, self: !!(open.context as { self?: boolean } | null)?.self } : null };
}
/** A conversation Naina wants to have now (notified within calling hours): the HRMS rings for it. */
export async function nainaRing(me: Me) {
  // Asked every few seconds from every HRMS page: one indexed query when nothing is waiting.
  const call = await db.aiHrCall.findFirst({ where: { staffId: me.id, status: "notified" }, orderBy: { createdAt: "asc" }, select: { id: true, reason: true, attempts: true } });
  if (!call) return null;
  const info = await nainaInfo(me);
  return info ? { ...call, cfg: { voice: info.voice, tts: info.tts, serverVoice: info.serverVoice, speech: info.speech, sttModel: info.sttModel, modelSource: info.modelSource, recognizer: info.recognizer } } : null;
}
/** The employee's thread with Naina: their recent conversations, oldest first (only what retention still keeps). */
export async function nainaThread(me: Me) {
  const calls = await db.aiHrCall.findMany({ where: { staffId: me.id, startedAt: { not: null } }, orderBy: { startedAt: "desc" }, take: 10, include: { turns: { orderBy: { seq: "asc" } } } });
  return calls.reverse().map((c) => ({ id: c.id, reason: c.reason, day: isoOf(c.day), status: c.status, self: !!(c.context as { self?: boolean } | null)?.self, turns: c.turns.map((t) => ({ who: t.who as "ai" | "employee", text: openText(t.textSealed), at: t.at.toISOString() })) }));
}
/** Starts a chat the employee opened themselves (at most 30 a day). */
async function beginSelf(me: Me) {
  const cfg = await loadConfig();
  if (!cfg.enabled) throw new UserError("Naina isn't switched on for the company yet.");
  const today = todayISO();
  if (await db.aiHrCall.count({ where: { staffId: me.id, eventKey: { startsWith: `self:${me.id}:` }, day: dateOnly(today) } }) >= 30) throw new UserError("That's a lot of chats today. Please contact HR directly.");
  const staff = await db.staffUser.findUniqueOrThrow({ where: { id: me.id }, select: { name: true } });
  const context = { topic: "Employee started a chat", self: true };
  const ctx = await ctxFor({ reason: "manual", context, staff, staffId: me.id }, cfg);
  const t = startSelf(ctx, cfg.defaultLang);
  const call = await db.aiHrCall.create({ data: { staffId: me.id, reason: "manual", day: dateOnly(today), eventKey: `self:${me.id}:${randomUUID()}`, maxAttempts: 1, status: "in_progress", startedAt: new Date(), createdBy: me.id, context, state: withSpeech(t.state, t.speech) } });
  await db.aiHrTurn.create({ data: { callId: call.id, seq: 0, who: "ai", textSealed: sealText(t.reply), lang: t.state.lang } });
  return call.id;
}
/** The conversation a message to Naina belongs to: the open one, a waiting one (opened now), or a new chat. */
export async function nainaConversation(me: Me): Promise<{ id: string; fresh: boolean }> {
  if (!(await loadConfig()).enabled) throw new UserError("Naina isn't switched on for the company yet.");
  const open = await db.aiHrCall.findMany({ where: { staffId: me.id, status: { in: OPEN } }, orderBy: { createdAt: "asc" } });
  const live = open.find((c) => c.status === "in_progress");
  // A conversation left open for hours is wrapped up, so a new question starts cleanly.
  if (live && live.startedAt && Date.now() - live.startedAt.getTime() > 3 * 3600_000) await endCall(me, live.id);
  else if (live) return { id: live.id, fresh: false };
  const waiting = open.find((c) => c.status !== "in_progress");
  if (waiting) { await beginCall(me, waiting.id); return { id: waiting.id, fresh: true }; }
  const back = await returnMissed(me);
  if (back) { await beginCall(me, back); return { id: back, fresh: true }; }
  return { id: await beginSelf(me), fresh: true };
}
/**
 * Calling Naina back: the employee opens Naina after a call they missed today (e.g. from the missed-call email). The
 * missed conversation starts again, if it's still needed (not checked in meanwhile, not checked out, no leave since).
 */
async function returnMissed(me: Me): Promise<string | null> {
  const today = dateOnly(todayISO());
  const missed = await db.aiHrCall.findFirst({ where: { staffId: me.id, status: "no_answer", day: today, attempts: { gt: 0 } }, orderBy: { endedAt: "desc" } });
  if (!missed || (await stillNeeded(missed))) return null;
  if ((await db.aiHrConsent.findUnique({ where: { staffId: me.id } }))?.status === "stopped") return null;
  try {
    const c = await db.aiHrCall.create({ data: { staffId: me.id, reason: missed.reason, day: missed.day, eventKey: `return:${missed.id}`, maxAttempts: 1, status: "notified", attempts: 1, context: missed.context ?? {}, createdBy: "callback" } });
    return c.id;
  } catch (e) { if (P2002(e)) return null; throw e; } // called back once already
}
/** A typed message to Naina in Chats. A bare "hi" just opens the conversation; anything else is answered. */
export async function nainaSend(me: Me, raw: string) {
  const text = z.string().trim().min(1, "Type a message.").max(1000, "Keep it under 1,000 characters.").parse(raw);
  if (!(await loadConfig()).enabled) throw new UserError("Naina isn't switched on for the company yet.");
  // A new joiner asking "what next?" (or "Hindi"): their next step, straight from their records.
  if (!(await db.aiHrCall.count({ where: { staffId: me.id, status: "in_progress" } })) && (await answerFirstSteps(me.id, text))) return { callId: "", done: true };
  const { id, fresh } = await nainaConversation(me);
  if (fresh && GREETING.test(text)) return { callId: id, done: false };
  const r = await sendTurn(me, id, { text });
  return { callId: id, done: r.done };
}
/** The employee closes the chat. A chat they opened and never wrote in is simply dropped (nothing for HR). */
export async function nainaEnd(me: Me) {
  const live = await db.aiHrCall.findFirst({ where: { staffId: me.id, status: "in_progress" }, orderBy: { createdAt: "desc" }, select: { id: true, context: true } });
  if (!live) return;
  const self = !!(live.context as { self?: boolean } | null)?.self;
  if (self && !(await db.aiHrTurn.count({ where: { callId: live.id, who: "employee" } }))) {
    await db.aiHrCall.update({ where: { id: live.id }, data: { status: "cancelled", suppressReason: "The employee closed the chat without writing.", endedAt: new Date() } });
    return;
  }
  await endCall(me, live.id);
}

/** Canonical phrasing for an intent a local model suggested, so the engine's own rules decide what happens next. */
const CANON: Partial<Record<string, string>> = { coming: "haan aa raha hoon", absent: "aaj nahi aa paunga", leave_applied: "leave apply kar di hai", want_leave: "leave chahiye", wfh: "work from home", already_checked_in: "main office mein hoon", attendance_issue: "check in nahi ho raha, app problem", still_working: "abhi bhi kaam kar raha hoon", forgot_checkout: "checkout bhool gaya", overtime_accept: "haan kar lunga", overtime_reject: "nahi kar paunga", overtime_clarify: "kitne ghante ka hai", busy: "abhi busy hoon", yes: "haan", no: "nahi" };

/** One employee turn, typed or spoken. Audio goes to the self-hosted speech service and is not stored. */
export async function sendTurn(me: Me, id: string, input: { text?: string; audio?: Blob | null; speak?: boolean; sttMs?: number; diag?: string }) {
  await enforce("aiHrTurn", `hrms:${me.id}`);
  const call = await ownCall(me, id);
  if (call.status !== "in_progress") throw new UserError("This conversation isn't active. Open it again.");
  const cfg = await loadConfig();
  let text = String(input.text ?? "").slice(0, 1000).trim(), sttMs: number | null = Number.isFinite(input.sttMs) && input.sttMs! > 0 ? Math.min(600_000, Math.round(input.sttMs!)) : null;
  if (!text && input.audio && input.audio.size > 0) {
    if (input.audio.size > 3_000_000) throw new UserError("That recording is too long. Keep each answer short.");
    if (!ai.serviceConfig()) throw new UserError("Voice isn't available right now. Please type your answer.");
    try { const r = await ai.transcribe(input.audio); text = r.text; sttMs = r.ms; }
    catch (e) { log.warn("ai-hr stt failed", { err: e instanceof Error ? e.message : String(e) }); throw new UserError("I couldn't hear that clearly. Please try again or type your answer."); }
  }
  // Nothing heard: the browser says why (no-speech, network, not-allowed…), for the server log only; never the voice.
  if (!text && input.diag) log.info("ai-hr nothing heard", { call: id, diag: input.diag.replace(/[^\w:,.-]/g, "").slice(0, 200) });
  const prev = call.state as unknown as State;
  const ctx = await ctxFor(call, cfg);
  let used = text, llmMs: number | null = null, intentNote = "";
  // A local model may place an utterance the rules can't, but only by choosing one of the engine's own intents.
  if (text && cfg.llmAssist && understand(text, ctx.nowMin, { reason: call.reason, custom: ctx.vocabulary }).primary === "unknown") {
    const t0 = Date.now();
    const m = await ai.classify(text, call.reason, prev.lastQ ?? "");
    if (m && m.intent !== "unknown" && CANON[m.intent]) { used = `${CANON[m.intent]}${m.eta ? " " + m.eta : ""}`; intentNote = `llm:${m.intent}`; llmMs = Date.now() - t0; }
  }
  const r = step(prev, ctx, used);
  const seq = await db.aiHrTurn.count({ where: { callId: id } });
  const audio = input.speak && r.reply ? await maybeSpeak(r.speech || r.reply, cfg) : null;
  const writes: Prisma.PrismaPromise<unknown>[] = [
    db.aiHrTurn.create({ data: { callId: id, seq, who: "employee", textSealed: sealText(text), lang: r.nlu?.lang ?? r.state.lang, intent: intentNote || (r.nlu?.primary ?? (text ? "" : "silence")), sttMs, llmMs } }),
    db.aiHrCall.update({ where: { id }, data: { state: withSpeech(r.state, r.reply ? r.speech : undefined) } }),
  ];
  if (r.reply) writes.push(db.aiHrTurn.create({ data: { callId: id, seq: seq + 1, who: "ai", textSealed: sealText(r.reply), lang: r.state.lang, ttsMs: audio?.ms ?? null } }));
  await db.$transaction(writes);
  if (r.done) await finish(id);
  return { reply: r.reply, speech: r.speech ?? r.reply, done: r.done, heard: text, audio, lang: r.state.lang };
}

/** The employee hangs up. What was said so far is kept and summarised. */
export async function endCall(me: Me, id: string) {
  const call = await ownCall(me, id);
  if (call.status !== "in_progress") return;
  await closeIdle(call);
}
/** Ends an open conversation: one Naina started and the employee left is incomplete for HR; their own chat is just over. */
async function closeIdle(call: { id: string; state: Prisma.JsonValue; context: Prisma.JsonValue }) {
  const id = call.id;
  const st = call.state as unknown as State;
  // A chat the employee started and closed is simply over; one Naina started and they left is incomplete for HR.
  const self = !!(call.context as { self?: boolean } | null)?.self;
  if (!st.ended) { st.ended = true; st.endReason = self ? "resolved" : "incomplete"; if (!self && !st.flags.followup.includes("incomplete")) st.flags.followup.push("incomplete"); }
  await db.aiHrCall.update({ where: { id }, data: { state: st as unknown as Prisma.InputJsonValue } });
  await finish(id);
}

/** Stores the validated outcome, records follow-ups for HR, applies a stop request, and tells HR what needs a person. */
async function finish(id: string) {
  const call = await db.aiHrCall.findUniqueOrThrow({ where: { id }, include: { turns: { orderBy: { seq: "asc" } }, staff: { select: { name: true } } } });
  if (call.status === "completed") return;
  const cfg = await loadConfig();
  const st = call.state as unknown as State;
  const now = new Date();
  let o: CallOutput;
  try {
    o = buildOutput(st, { organisationId: ORG_ID, employeeId: call.staffId, reason: call.reason as CallReason, transcript: call.turns.map((t) => ({ who: t.who as "ai" | "employee", text: openText(t.textSealed) })), startedAt: call.startedAt, endedAt: now, status: "completed" });
  } catch (e) {
    log.error("ai-hr output failed validation", { err: e });
    await db.$transaction([
      db.aiHrCall.update({ where: { id }, data: { status: "failed", endedAt: now } }),
      db.aiHrAction.create({ data: { callId: id, staffId: call.staffId, kind: "hr_followup", payload: { detail: "The conversation's outcome could not be validated. Please check the transcript." } } }),
    ]);
    return;
  }
  const actions = o.recommended.map((r) => ({ callId: id, staffId: call.staffId, kind: r.kind, priority: r.priority, payload: { detail: r.detail, eta: o.expectedArrivalTime, callbackTime: o.callbackTime, overtime: o.overtimeResponse, reason: o.reasonCategory }, status: ["expected_arrival", "stop_calls", "work_update"].includes(r.kind) ? "done" : "open" }));
  await db.$transaction([
    db.aiHrCallResponse.create({ data: { callId: id, reasonCategory: o.reasonCategory, employeeResponse: o.employeeResponse, expectedArrival: o.expectedArrivalTime ?? "", leaveRequestIntent: o.leaveRequestIntent, overtimeResponse: o.overtimeResponse ?? "", callbackRequested: o.callbackRequested, callbackTime: o.callbackTime ?? "", humanEscalationRequired: o.humanEscalationRequired, employeeRequestedStop: o.employeeRequestedStop, summary: o.conversationSummary, confidence: o.confidenceScore, said: o.said, inferred: o.inferred, recommended: o.recommended } }),
    db.aiHrCall.update({ where: { id }, data: { status: "completed", endedAt: now, retainUntil: new Date(now.getTime() + cfg.retentionDays * 86400_000) } }),
    ...actions.map((a) => db.aiHrAction.create({ data: a })),
    ...(o.employeeRequestedStop ? [db.aiHrConsent.upsert({ where: { staffId: call.staffId }, update: { status: "stopped", source: "ai_call", reason: "Asked during an AI conversation", changedAt: now }, create: { staffId: call.staffId, status: "stopped", source: "ai_call", reason: "Asked during an AI conversation" } })] : []),
  ]);
  // A callback becomes a new conversation at the time asked (today), as a fresh event.
  if (o.callbackRequested && o.callbackTime && /^\d{2}:\d{2}$/.test(o.callbackTime)) {
    const when = new Date(`${todayISO(now)}T${o.callbackTime}:00+05:30`);
    if (when > now) await db.aiHrCall.create({ data: { staffId: call.staffId, reason: call.reason, day: call.day, eventKey: `callback:${id}`, maxAttempts: 1, nextAttemptAt: when, context: call.context ?? {}, createdBy: "callback" } }).catch((e) => { if (!P2002(e)) throw e; });
  }
  const hr = (await holders("attendance")).filter((x) => x !== call.staffId);
  if (o.escalationPriority === "urgent") await notify(hr, `URGENT · AI HR Assistant: ${call.staff.name} needs HR now (${o.conversationSummary}). Open AI HR Assistant → Escalations.`.slice(0, 240), "aihr");
  else if (o.humanEscalationRequired) await notify(hr, `AI HR Assistant: ${call.staff.name} asked for HR follow-up. Open AI HR Assistant → Escalations.`, "aihr");
  // A work update (asked for, or after being offline) goes to the person's manager and whoever asked for it.
  const mgrOf = async () => (await db.hrProfile.findUnique({ where: { staffId: call.staffId }, select: { managerId: true } }))?.managerId ?? null;
  // Manager: a task they confirmed finished is marked done (their own task, after an explicit yes); the assigner and manager are told.
  if (call.reason === "task_followup") {
    const cx = (call.context ?? {}) as { task?: { id?: string; title?: string }; requestedBy?: string };
    const to = [...new Set([await mgrOf(), cx.requestedBy].filter((x): x is string => !!x && x !== call.staffId))];
    if (st.slots.taskDone && cx.task?.id) {
      const r = await db.hrTask.updateMany({ where: { id: cx.task.id, assigneeId: call.staffId, status: "open" }, data: { status: "done", col: "done", doneAt: now } });
      if (r.count && to.length) await notify(to, `Naina: ${call.staff.name} finished the task "${cx.task.title ?? ""}" (marked done after they confirmed).`.slice(0, 240), "tasks");
    } else if (st.slots.taskEta && to.length) {
      await notify(to, `Naina: ${call.staff.name} expects to finish the overdue task "${cx.task?.title ?? ""}" by ${st.slots.taskEta.date}${st.slots.taskEta.at ? " " + st.slots.taskEta.at : ""}.${st.slots.blocker ? ` Blocker: ${st.slots.blocker}` : ""}`.slice(0, 240), "tasks");
    } else if (to.length && (st.slots.blocker || st.flags.followup.includes("task_eta_unknown"))) {
      await notify(to, `Naina: ${call.staff.name} couldn't give a finish date for the overdue task "${cx.task?.title ?? ""}".${st.slots.blocker ? ` Blocker: ${st.slots.blocker}` : ""} Please agree a timeline.`.slice(0, 240), "tasks");
    }
  }
  // Team lead: the reporting manager hears when someone is running late or won't come in.
  if (cfg.tellManager && (call.reason === "late" || call.reason === "absent") && ["coming", "absent", "leave_applied", "half_day", "wfh"].includes(o.employeeResponse)) {
    const m = await mgrOf();
    const why = st.slots.lateNote ?? (o.reasonCategory && o.reasonCategory !== "other" ? o.reasonCategory.replace(/_/g, " ") : "");
    const what = o.employeeResponse === "coming" ? `is running late${o.expectedArrivalTime ? `, expected by ${o.expectedArrivalTime}` : ""}` : o.employeeResponse === "absent" ? "won't be in today" : o.employeeResponse === "wfh" ? "asked to work from home today" : o.employeeResponse === "half_day" ? "asked for a half day" : "has applied for leave today";
    if (m && m !== call.staffId) await notify([m], `Naina: ${call.staff.name} ${what}${why ? ` (reason: ${why})` : ""}.`.slice(0, 240), "aihr");
  }
  if ((call.reason === "work_update" || call.reason === "offline" || call.reason === "standup") && (st.slots.update || st.slots.blocker)) {
    const mgr = await mgrOf();
    const by = ((call.context ?? {}) as { requestedBy?: string }).requestedBy;
    const to = [...new Set([mgr, by].filter((x): x is string => !!x && x !== call.staffId))];
    const what = st.slots.blocker && st.slots.blocker !== st.slots.update ? `"${st.slots.update ?? ""}" · Blocker: "${st.slots.blocker}"` : `"${st.slots.update ?? st.slots.blocker}"`;
    if (to.length) await notify(to, `Naina: ${call.staff.name}'s ${call.reason === "offline" ? "reply about being offline" : call.reason === "standup" ? "plan for today" : "work update"}: ${what}`.slice(0, 240), "aihr");
  }
  if (call.reason === "overtime" && o.overtimeResponse && o.overtimeResponse !== "none") {
    const by = ((call.context ?? {}) as { requestedBy?: string }).requestedBy;
    if (by) await notify([by], `AI HR Assistant: ${call.staff.name} ${o.overtimeResponse === "accepted" ? "is available for" : o.overtimeResponse === "rejected" ? "is not available for" : "has questions about"} the overtime you requested. You decide; nothing was approved automatically.`, "aihr");
  }
}

export async function setConsent(me: Me, allowed: boolean) {
  await db.aiHrConsent.upsert({ where: { staffId: me.id }, update: { status: allowed ? "allowed" : "stopped", source: "employee", reason: "", changedAt: new Date() }, create: { staffId: me.id, status: allowed ? "allowed" : "stopped", source: "employee" } });
  if (!allowed) await db.aiHrCall.updateMany({ where: { staffId: me.id, status: { in: ["scheduled", "notified"] } }, data: { status: "suppressed", suppressReason: "Employee switched AI conversations off.", nextAttemptAt: null } });
  await audit(me, allowed ? "AI conversations turned on" : "AI conversations turned off");
}

// ── HR side
export async function overview(me: Me) {
  need(me, "attendance");
  const since = new Date(Date.now() - 30 * 86400_000);
  const [byStatus, byReason, resp, actions, consentsOff, cfg, health] = await Promise.all([
    db.aiHrCall.groupBy({ by: ["status"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
    db.aiHrCall.groupBy({ by: ["reason"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
    db.aiHrCallResponse.findMany({ where: { createdAt: { gte: since } }, select: { employeeResponse: true, overtimeResponse: true, callbackRequested: true, humanEscalationRequired: true, employeeRequestedStop: true, confidence: true } }),
    db.aiHrAction.groupBy({ by: ["status", "priority"], _count: { _all: true } }),
    db.aiHrConsent.count({ where: { status: "stopped" } }), loadConfig(), ai.health(),
  ]);
  const st = Object.fromEntries(byStatus.map((x) => [x.status, x._count._all])) as Record<string, number>;
  const kn = await db.aiHrKnowledgeDoc.groupBy({ by: ["status"], _count: { _all: true } });
  const lastEval = await db.aiHrEvalRun.findFirst({ orderBy: { startedAt: "desc" } });
  return {
    enabled: cfg.enabled, total: byStatus.reduce((a, x) => a + x._count._all, 0),
    completed: st.completed ?? 0, failed: st.failed ?? 0, pending: (st.scheduled ?? 0) + (st.notified ?? 0), live: st.in_progress ?? 0, noAnswer: st.no_answer ?? 0, suppressed: (st.suppressed ?? 0) + (st.cancelled ?? 0),
    byReason: Object.fromEntries(byReason.map((x) => [x.reason, x._count._all])) as Record<string, number>,
    late: resp.filter((r) => r.employeeResponse === "coming").length, absent: resp.filter((r) => r.employeeResponse === "absent").length,
    otAccepted: resp.filter((r) => r.overtimeResponse === "accepted").length, otRejected: resp.filter((r) => r.overtimeResponse === "rejected").length,
    callbacks: resp.filter((r) => r.callbackRequested).length, escalations: resp.filter((r) => r.humanEscalationRequired).length, stops: resp.filter((r) => r.employeeRequestedStop).length,
    avgConfidence: resp.length ? Math.round((resp.reduce((a, r) => a + r.confidence, 0) / resp.length) * 100) : null,
    openActions: actions.filter((a) => a.status === "open").reduce((a, x) => a + x._count._all, 0), urgentOpen: actions.filter((a) => a.status === "open" && a.priority === "urgent").reduce((a, x) => a + x._count._all, 0),
    consentsOff, health, knowledge: Object.fromEntries(kn.map((x) => [x.status, x._count._all])) as Record<string, number>,
    scenarios: { library: LIBRARY_VERSION, total: libraryScenarios().length, custom: await db.aiHrScenario.count({ where: { disabled: false } }) },
    lastEval: lastEval ? { at: lastEval.startedAt.toISOString(), total: lastEval.total, passed: lastEval.passed } : null,
  };
}

const callFilter = z.object({ reason: z.enum([...CALL_REASONS, ""]).default(""), status: z.string().max(20).default(""), days: z.coerce.number().int().min(1).max(365).default(30) });
export async function listCalls(me: Me, raw: z.input<typeof callFilter> = {}) {
  need(me, "attendance");
  const f = callFilter.parse(raw);
  const rows = await db.aiHrCall.findMany({
    where: { createdAt: { gte: new Date(Date.now() - f.days * 86400_000) }, ...(f.reason ? { reason: f.reason } : {}), ...(f.status ? { status: f.status } : {}) },
    orderBy: { createdAt: "desc" }, take: 200, include: { staff: { select: { name: true, empNo: true } }, response: true },
  });
  return rows.map((c) => ({ id: c.id, name: c.staff.name, empNo: c.staff.empNo, reason: c.reason, day: isoOf(c.day), status: c.status, attempts: c.attempts, createdAt: c.createdAt.toISOString(), startedAt: c.startedAt?.toISOString() ?? null, endedAt: c.endedAt?.toISOString() ?? null, suppressReason: c.suppressReason, response: c.response ? { employeeResponse: c.response.employeeResponse, reason: c.response.reasonCategory, eta: c.response.expectedArrival, overtime: c.response.overtimeResponse, callback: c.response.callbackTime, escalate: c.response.humanEscalationRequired, stop: c.response.employeeRequestedStop, summary: c.response.summary, confidence: c.response.confidence } : null }));
}
/** Opens a transcript (HR with Attendance). Each opening is written to the audit log. */
export async function callDetail(me: Me, id: string) {
  need(me, "attendance");
  const c = await db.aiHrCall.findUnique({ where: { id }, include: { staff: { select: { name: true, empNo: true } }, turns: { orderBy: { seq: "asc" } }, response: true, attemptRows: { orderBy: { at: "asc" } }, actions: true } });
  if (!c) throw new UserError("Conversation not found.");
  await audit(me, "AI conversation transcript opened", `${c.staff.empNo} · ${c.reason} · ${isoOf(c.day)}`);
  return {
    id: c.id, name: c.staff.name, empNo: c.staff.empNo, reason: c.reason, day: isoOf(c.day), status: c.status, context: c.context,
    turns: c.turns.map((t) => ({ who: t.who, text: openText(t.textSealed), lang: t.lang, intent: t.intent, at: t.at.toISOString(), sttMs: t.sttMs, llmMs: t.llmMs, ttsMs: t.ttsMs })),
    response: c.response, attempts: c.attemptRows.map((a) => ({ n: a.n, outcome: a.outcome, detail: a.detail, at: a.at.toISOString() })),
    actions: c.actions.map((a) => ({ id: a.id, kind: a.kind, status: a.status, priority: a.priority })), retainUntil: c.retainUntil?.toISOString() ?? null,
  };
}
export async function actionsBoard(me: Me, status: "open" | "all" = "open") {
  need(me, "attendance");
  const rows = await db.aiHrAction.findMany({ where: status === "open" ? { status: "open" } : {}, orderBy: [{ priority: "desc" }, { createdAt: "desc" }], take: 200 });
  const staff = await db.staffUser.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.staffId))] } }, select: { id: true, name: true, empNo: true } });
  return rows.map((a) => ({ id: a.id, callId: a.callId, staffId: a.staffId, name: staff.find((s) => s.id === a.staffId)?.name ?? "", empNo: staff.find((s) => s.id === a.staffId)?.empNo ?? "", kind: a.kind, priority: a.priority, status: a.status, detail: String((a.payload as { detail?: string })?.detail ?? ""), reason: String((a.payload as { reason?: string })?.reason ?? ""), note: a.note, createdAt: a.createdAt.toISOString(), decidedAt: a.decidedAt?.toISOString() ?? null }));
}
/**
 * HR's decision on a proposal. Approving records the decision and tells the employee; the AI never writes leave,
 * attendance, pay or overtime rows. HR applies an approved change in the screen that owns it (Leave Management,
 * Attendance corrections, Payroll), so every existing rule and approval there still applies.
 */
export async function decideAction(me: Me, id: string, approve: boolean, note = "", leaveType = "") {
  need(me, "attendance");
  const a = await db.aiHrAction.findUnique({ where: { id } });
  if (!a) throw new UserError("Action not found.");
  if (a.status !== "open") throw new UserError("This was already decided.");
  if (a.staffId === me.id && me.role !== "admin") throw new UserError("Someone else has to decide something about you.");
  const n = z.string().trim().max(300).parse(note);
  if (!approve && n.length < 3) throw new UserError("Say why, in a few words.");
  // An approved leave draft becomes a real leave through the HRMS's own rules (balance, overlap, weekends, holidays),
  // filed for the employee and approved by this HR person. Any rule that refuses it leaves the proposal open.
  if (approve && (a.kind === "leave_draft" || a.kind === "half_day_request")) {
    const type = z.enum(APPLY_IDS, { error: "Choose the leave type." }).parse(leaveType);
    const call = a.callId ? await db.aiHrCall.findUnique({ where: { id: a.callId }, select: { day: true } }) : null;
    const day = isoOf(call?.day ?? new Date());
    const u = await db.staffUser.findUniqueOrThrow({ where: { id: a.staffId }, include: { hr: true } });
    const employee = { ...me, id: u.id, name: u.name, first: u.name.split(" ")[0], role: u.hr?.role ?? "employee", staffRole: u.role } as Me;
    await applyLeave(employee, { type, from: day, to: day, half: a.kind === "half_day_request", reason: `From an AI HR conversation (approved by ${me.name})` });
    const leave = await db.hrLeave.findFirstOrThrow({ where: { staffId: a.staffId, status: "pending", fromDay: dateOnly(day) }, orderBy: { createdAt: "desc" } });
    await decideLeave(me, leave.id, true);
    await db.aiHrAction.update({ where: { id }, data: { status: "done", note: [n, `${leaveLabel(type)} recorded`].filter(Boolean).join(" · "), decidedBy: me.id, decidedAt: new Date(), payload: { ...(a.payload as object), leaveId: leave.id } } });
    await audit(me, "AI leave draft approved", `${a.staffId} · ${type} · ${day}`);
    return;
  }
  await db.aiHrAction.update({ where: { id }, data: { status: approve ? "approved" : "rejected", note: n, decidedBy: me.id, decidedAt: new Date() } });
  const tell: Record<string, string> = { leave_draft: "HR reviewed the leave you mentioned in your AI conversation and couldn't approve it", wfh_request: approve ? "Your work-from-home request from the AI conversation was approved by HR." : "Your work-from-home request from the AI conversation wasn't approved", half_day_request: "Your half-day request from the AI conversation wasn't approved" };
  if (tell[a.kind]) await notify([a.staffId], `${tell[a.kind]}${!approve && n ? `: ${n}` : approve ? "" : "."}`, approve && a.kind !== "wfh_request" ? "leave" : "aicall");
  await audit(me, `AI action ${approve ? "approved" : "rejected"}`, `${a.kind} · ${a.staffId}${n ? " · " + n : ""}`);
}

// ── Retention and deletion
export async function retentionSweep(now = new Date()) {
  const due = await db.aiHrCall.findMany({ where: { retainUntil: { lte: now } }, select: { id: true }, take: 500 });
  for (const c of due) await purgeTranscript(c.id);
  return due.length;
}
async function purgeTranscript(callId: string) {
  await db.$transaction([
    db.aiHrTurn.deleteMany({ where: { callId } }),
    db.aiHrCall.update({ where: { id: callId }, data: { state: {}, retainUntil: null } }),
    db.aiHrCallResponse.updateMany({ where: { callId }, data: { said: [] } }),
  ]);
}
/** Deletes a transcript now (on an employee's request or for a correction). The structured outcome stays, without quotes. */
export async function deleteTranscript(me: Me, callId: string) {
  needAdmin(me);
  const c = await db.aiHrCall.findUnique({ where: { id: callId }, select: { staffId: true, reason: true } });
  if (!c) throw new UserError("Conversation not found.");
  await purgeTranscript(callId);
  await audit(me, "AI conversation transcript deleted", `${c.staffId} · ${c.reason}`);
}

// ── Scenarios, evaluation and the playground
export async function scenarioAdmin(me: Me) {
  need(me, "attendance");
  const v = validateLibrary();
  const custom = await db.aiHrScenario.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  const runs = await db.aiHrEvalRun.findMany({ orderBy: { startedAt: "desc" }, take: 10 });
  const sample = libraryScenarios().filter((_, i) => i % 10 === 0).map((s) => ({ id: s.id, category: s.categoryName, reason: s.callReason, opening: s.opening, english: s.english, hindi: s.hindi, expect: s.expect, split: s.split }));
  return { version: LIBRARY_VERSION, validation: { total: v.total, categories: v.categories, valid: v.valid, duplicates: v.duplicates.length, problems: v.problems.length, perCategory: v.perCategory }, sample, custom: custom.map((c) => ({ id: c.id, category: c.category, utterance: c.utterance, callReason: c.callReason, expect: c.expect, disabled: c.disabled, createdAt: c.createdAt.toISOString() })), runs: runs.map((r) => ({ id: r.id, at: r.startedAt.toISOString(), split: r.split, total: r.total, passed: r.passed, metrics: r.metrics, failures: r.failures })) };
}
const scInput = z.object({ category: z.string().trim().min(2).max(60), utterance: z.string().trim().min(2).max(400), callReason: z.enum(CALL_REASONS), expect: z.string().trim().min(3, "Say what should happen, e.g. s=coming eta=11:00").max(200) });
export async function addScenario(me: Me, raw: z.input<typeof scInput>) {
  need(me, "attendance");
  const i = scInput.parse(raw);
  const ex = parseExpect(i.expect);
  if (!Object.keys(ex).length) throw new UserError("Write the expectation as key=value, e.g. s=coming eta=11:00.");
  await db.aiHrScenario.create({ data: { category: i.category, utterance: i.utterance, callReason: i.callReason, expect: ex, createdBy: me.id } });
  await audit(me, "AI scenario added", `${i.category} · ${i.callReason}`);
}
export async function toggleScenario(me: Me, id: string, disabled: boolean) {
  need(me, "attendance");
  await db.aiHrScenario.update({ where: { id }, data: { disabled } });
}
/** Runs the whole library (plus HR's own scenarios) through the engine and stores the result. */
export async function runEvaluation(me: Me) {
  need(me, "attendance");
  const run = await db.aiHrEvalRun.create({ data: { by: me.id } });
  const custom = await db.aiHrScenario.findMany({ where: { disabled: false } });
  const list: Scenario[] = [...libraryScenarios(), ...custom.map((c, i) => ({ id: `custom-${i + 1}`, category: `custom:${c.category}`, categoryName: c.category, callReason: c.callReason as CallReason, situation: c.utterance, opening: c.utterance.split("||")[0].trim(), turns: c.utterance.split("||").map((t) => t.trim()), english: c.utterance, hindi: c.utterance, hindiSource: "category" as const, objective: "", escalation: "", expect: c.expect as Record<string, string>, split: "tuning" as const }))];
  const r = evaluateAll(list, LIBRARY_VERSION, { vocabulary: await loadVocabulary() });
  await db.aiHrEvalRun.update({ where: { id: run.id }, data: { total: r.total, passed: r.passed, metrics: { ...r.metrics, bySplit: r.bySplit } as unknown as Prisma.InputJsonValue, failures: r.failures.slice(0, 100).map((f) => ({ id: f.id, failed: f.failed })), finishedAt: new Date() } });
  await audit(me, "AI scenario evaluation run", `${r.passed}/${r.total}`);
  return { total: r.total, passed: r.passed };
}
const pgInput = z.object({ reason: z.enum(CALL_REASONS), lines: z.array(z.string().max(500)).max(12), lang: z.enum(["hinglish", "hi", "en"]).default("hinglish") });
/** Plays a conversation without contacting anyone or saving anything (HR's test bench). */
export async function playground(me: Me, raw: z.input<typeof pgInput>) {
  need(me, "attendance");
  const i = pgInput.parse(raw);
  const idx = await knowledgeIndex();
  const ctx: Ctx = { name: me.first, nowMin: nowMinIST(new Date()), shiftStart: "10:00", shiftEnd: "19:00", retentionDays: (await loadConfig()).retentionDays, kb: kbFrom(idx), vocabulary: await loadVocabulary(), overtime: i.reason === "overtime" ? { date: addDays(todayISO(), 1), hours: 2, from: "19:00", why: "testing" } : undefined };
  const r = converse(i.reason, ctx, i.lines);
  const o = buildOutput(r.state, { organisationId: ORG_ID, employeeId: me.id, reason: i.reason, transcript: r.turns, status: r.state.ended ? "completed" : "in_progress" });
  return { turns: r.turns, output: o, lang: r.state.lang as Lang };
}
export async function modelStatus(me: Me) {
  need(me, "attendance");
  const config = await loadConfig();
  return { health: await ai.health(), sip: process.env.AI_HR_SIP_ENABLED === "1", mail: mailEnabled(), google: { allowed: externalTtsAllowed(), configured: googleConfigured(), usedThisMonth: await monthUsage(), voices: GOOGLE_VOICES }, config, checkedAt: new Date().toISOString(), speechFiles: await speechFilesStatus(config.sttModel) };
}
export { can };
