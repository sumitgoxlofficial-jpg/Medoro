import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { seal } from "@/server/vault";
import { addDays, dateOnly, isoOf, todayISO } from "@/lib/dates";
import { loadSettings, notify } from "../auth";
import { evaluationOf } from "../training/service";

// A new joiner's first steps, worked out live from their records: the "Your first day" card on the dashboard, Naina's
// "what next?" answer, her nudges and congratulations, and the stuck alert and day summary for their manager and HR.

export const JOINED_WITHIN_DAYS = 30;
/** Nudges and day summaries run on a joiner's first working week only. */
const NUDGE_DAYS = 7;
const NUDGE_AT = 12 * 60, STUCK_AT = 15 * 60, SUMMARY_AT = 18 * 60; // India time, minutes after midnight

export type StepId = "checkin" | "photo" | "details" | "tour" | "course" | "leads";
export type Step = { id: StepId; label: string; how: string; detail: string; done: boolean; href: string };
type Lang = "en" | "hi";

const TEXT: Record<StepId, Record<Lang, { label: string; how: string }>> = {
  checkin: { en: { label: "Check in for the day", how: "Use the Check in button at the top of the HRMS (with a selfie if asked)." }, hi: { label: "Aaj ka check-in karein", how: "HRMS ke upar Check in button dabayein (selfie maange to selfie lein)." } },
  photo: { en: { label: "Upload a professional profile photo", how: "Plain white background, formal attire and the company logo." }, hi: { label: "Professional profile photo lagayein", how: "White background, formal kapde aur company logo ke saath." } },
  details: { en: { label: "Fill in your profile details", how: "Personal details, address, bank account and emergency contact." }, hi: { label: "Profile ki saari details bharein", how: "Personal details, address, bank account aur emergency contact." } },
  tour: { en: { label: "Watch the Medoro product tour", how: "In My Sales Training, under Product Tour." }, hi: { label: "Medoro product tour dekhein", how: "My Sales Training mein, Product Tour ke andar." } },
  course: { en: { label: "Complete the Sales Training course", how: "Select \"Start today's training\", then finish all lessons and the final exam today." }, hi: { label: "Sales Training course poora karein", how: "\"Start today's training\" dabayein, phir saare lessons aur final exam aaj hi poore karein." } },
  leads: { en: { label: "Make and log your first lead call", how: "Open My Leads, call a pharmacy, then select Log call." }, hi: { label: "Pehli lead call karein aur log karein", how: "My Leads kholein, pharmacy ko call karein, phir Log call dabayein." } },
};
const HREF: Record<StepId, string> = { checkin: "/staff/hrms/attendance", photo: "/staff/hrms/profile", details: "/staff/hrms/profile", tour: "/staff/hrms/training?tab=tour", course: "/staff/hrms/training", leads: "/staff/hrms/slleads" };

export type FirstDay = { name: string; first: string; joined: string; day: number; sales: boolean; managerId: string | null; steps: Step[]; done: number; total: number; next: Step | null };

/** The Sales course hasn't been started (not enrolled yet, or no lesson done). */
const courseNotStarted = (f: FirstDay) => { const c = f.steps.find((x) => x.id === "course"); return !!c && !c.done && (!c.detail || c.detail.startsWith("0/")); };

const notNew = new Set<string>(); // per server: people past their first month (checked once)

/** The joiner's steps, or null when they aren't a new joiner (or are the super admin). */
export async function firstDay(staffId: string, lang: Lang = "en"): Promise<FirstDay | null> {
  if (notNew.has(staffId)) return null;
  const u = await db.staffUser.findUnique({ where: { id: staffId }, select: { name: true, role: true, status: true, createdAt: true, hr: { select: { role: true, dept: true, joinDate: true, managerId: true, photo: true, address: true, emergencyName: true, emergencyPhone: true, bankLast4: true } } } });
  const h = u?.hr;
  const joined = h?.joinDate ? isoOf(h.joinDate) : u ? todayISO(u.createdAt) : "";
  const today = todayISO();
  if (!u || !h || u.role === "super_admin" || h.role === "admin" || u.status !== "active" || !joined || joined < addDays(today, -JOINED_WITHIN_DAYS)) { notNew.add(staffId); return null; }
  if (joined > today) return null; // hasn't joined yet
  const sales = h.role === "sales" || h.dept.trim().toLowerCase() === "sales";
  const settings = await loadSettings();
  const [checkedIn, a, calls] = await Promise.all([
    settings.checkin ? db.hrAttendance.count({ where: { staffId, inAt: { not: null }, day: { gte: dateOnly(joined) } } }) : Promise.resolve(0),
    sales ? db.trAssignment.findFirst({ where: { staffId }, select: { id: true } }) : Promise.resolve(null),
    sales ? db.leadLog.count({ where: { staffId } }) : Promise.resolve(0),
  ]);
  const ev = a ? await evaluationOf(a.id).catch(() => null) : null;
  const ok = (id: string) => !!ev?.req.find((r) => r.id === id)?.ok;
  const step = (id: StepId, done: boolean, detail = ""): Step => ({ id, ...TEXT[id][lang], detail, done, href: HREF[id] });
  const steps: Step[] = [
    ...(settings.checkin ? [step("checkin", checkedIn > 0)] : []),
    step("photo", !!h.photo),
    step("details", !!(h.address && h.emergencyName && h.emergencyPhone && h.bankLast4)),
    ...(sales ? [
      step("tour", ok("tour"), ev ? `${ev.tourDone}/${ev.tourTotal} chapters` : ""),
      step("course", ev?.status === "certified" || (ok("lessons") && ok("final")), ev ? `${ev.lessonsDone}/${ev.lessonsTotal} lessons` : ""),
      step("leads", calls > 0),
    ] : []),
  ];
  const done = steps.filter((s) => s.done).length;
  const day = Math.round((dateOnly(today).getTime() - dateOnly(joined).getTime()) / 86400_000) + 1;
  return { name: u.name, first: u.name.split(/\s+/)[0], joined, day, sales, managerId: h.managerId, steps, done, total: steps.length, next: steps.find((s) => !s.done) ?? null };
}

// ── Naina in Chats
const NAINA_SAYS = "welcome"; // conversations about the first steps share the welcome's label ("About your first steps")

/** Writes a short finished conversation from Naina (with the employee's question first, when they asked one). */
export async function nainaSays(staffId: string, texts: string[], asked?: string) {
  const now = Date.now();
  const turns = [...(asked ? [{ who: "employee", text: asked }] : []), ...texts.map((text) => ({ who: "ai", text }))];
  await db.aiHrCall.create({ data: {
    staffId, reason: NAINA_SAYS, day: dateOnly(todayISO()), eventKey: `firststeps:${staffId}:${randomUUID()}`, status: "completed", maxAttempts: 0, createdBy: "system",
    startedAt: new Date(now), endedAt: new Date(now), context: { topic: "First steps" },
    turns: { create: turns.map((t, seq) => ({ seq, who: t.who, textSealed: new Uint8Array(seal(t.text)), lang: "en", at: new Date(now + seq * 1000) })) },
  } });
}

const NEXT = /^(?:what(?:'s| is)? next|next(?: step)?|what now|now what|what should i do(?: now| next)?|what do i do(?: now| next)?|help|steps?|my steps|first steps|ab kya(?: karna hai| karu| karun| karoon)?|aage kya(?: karna hai| karu)?|agla(?: step| kaam)?(?: kya hai)?|kya karna hai|kya karu|kya karun|kya karoon|madad|अब क्या(?: करना है)?|आगे क्या|अगला(?: स्टेप)?(?: क्या है)?|क्या करना है)\s*[?.!]*$/i;
const ALL_HINDI = /^(?:hindi|hinglish|hindi me(?:in)?(?: batao| bataiye| samjhao)?|hinglish me(?:in)?(?: batao| bataiye)?|हिंदी(?: में)?(?: बताओ)?)\s*[?.!]*$/i;
const HINGLISH = /[ऀ-ॿ]|\b(?:kya|karna|karu|karun|karoon|aage|agla|batao|mein|kaise|hai|madad|ab)\b/i;

/** "What next?" from a new joiner: Naina answers with their next step (and Hinglish when asked in Hindi or Hinglish). Null when it isn't that question. */
export async function answerFirstSteps(staffId: string, raw: string): Promise<boolean> {
  const text = raw.trim();
  const all = ALL_HINDI.test(text);
  if (!all && !NEXT.test(text)) return false;
  const lang: Lang = all || HINGLISH.test(text) ? "hi" : "en";
  const f = await firstDay(staffId, lang);
  if (!f) return false;
  await nainaSays(staffId, [all ? allStepsText(f, "hi") : nextText(f, lang)], text);
  return true;
}

const line = (s: Step) => `${s.done ? "✓" : "○"} ${s.label}${s.detail && !s.done ? ` (${s.detail})` : ""}`;
export function nextText(f: FirstDay, lang: Lang) {
  if (!f.next) return lang === "hi" ? `Bahut badhiya, ${f.first}! Aapke saare first steps poore ho gaye hain (${f.total}/${f.total}). Aage ke kaam ke liye apne manager se baat karein, ya mujhse kuch bhi poochein.` : `Well done, ${f.first}. You have completed all your first steps (${f.total} of ${f.total}). Your manager will guide you on the next tasks, and you can ask me anything here.`;
  const n = f.next;
  return lang === "hi"
    ? `Aapka agla step: ${n.label}${n.detail ? ` (${n.detail})` : ""}.\n${n.how}\nYahan kholein: ${n.href}\n\nProgress: ${f.done}/${f.total} steps poore. Kabhi bhi "next" likhein, main agla step bata dungi.`
    : `Your next step: ${n.label}${n.detail ? ` (${n.detail})` : ""}.\n${n.how}\nOpen: ${n.href}\n\nProgress: ${f.done} of ${f.total} steps complete. Type "next" at any time and I will tell you the next step.`;
}
export function allStepsText(f: FirstDay, lang: Lang) {
  const head = lang === "hi" ? `${f.first}, ye aapke first steps hain, isi order mein:` : `${f.first}, these are your first steps, in order:`;
  const tail = lang === "hi" ? `Har step ke liye apne dashboard par "Your first day" card dekhein, ya "next" likhein.` : `See the "Your first day" card on your dashboard, or type "next" at any time.`;
  return `${head}\n\n${f.steps.map((s, i) => `${i + 1}. ${line(s)}\n   ${s.how} ${s.href}`).join("\n")}\n\n${tail}`;
}

// ── Nudges, congratulations, the stuck alert and the day summary (run from Naina's tick)
type Memo = { done: StepId[]; noon?: string; stuck?: string; eod?: string };
const memoKey = (id: string) => `firstday:${id}`;
const nowMin = (now: Date) => { const d = new Date(now.getTime() + 5.5 * 3600_000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };

/** Records where a joiner stands when the welcome goes out, so steps already done aren't congratulated. */
export async function startMemo(staffId: string) {
  const f = await firstDay(staffId);
  if (!f) return;
  const value = { done: f.steps.filter((s) => s.done).map((s) => s.id) } satisfies Memo;
  await db.hrSetting.upsert({ where: { key: memoKey(staffId) }, create: { key: memoKey(staffId), value }, update: { value } });
}

let lastRun = 0;
/** Goes over new joiners who got Naina's welcome. Cheap and safe to call every minute; never throws. */
export async function firstDayTick(now = new Date()) {
  if (now.getTime() - lastRun < 60_000) return;
  lastRun = now.getTime();
  try {
    const today = todayISO(now), minute = nowMin(now);
    const s = await loadSettings();
    const workday = !s.weekOff.includes(dateOnly(today).getUTCDay()) && !(await db.hrHoliday.findUnique({ where: { day: dateOnly(today) } }));
    const welcomed = await db.aiHrCall.findMany({ where: { eventKey: { startsWith: "welcome:" }, createdAt: { gte: new Date(now.getTime() - (NUDGE_DAYS + 1) * 86400_000) } }, select: { staffId: true } });
    if (!welcomed.length) return;
    const hr = (await db.staffUser.findMany({ where: { kind: "team", status: "active", deletedAt: null, role: { not: "super_admin" }, hr: { role: "hr" } }, select: { id: true } })).map((x) => x.id);
    for (const { staffId } of welcomed) {
      const f = await firstDay(staffId);
      if (!f || f.day > NUDGE_DAYS) continue;
      const row = await db.hrSetting.findUnique({ where: { key: memoKey(staffId) } });
      const memo: Memo = (row?.value as Memo | undefined) ?? { done: [] };
      const doneNow = f.steps.filter((x) => x.done).map((x) => x.id);
      const fresh = f.steps.filter((x) => x.done && !memo.done.includes(x.id));
      const next: Memo = { ...memo, done: doneNow };
      const bosses = [...new Set([...(f.managerId ? [f.managerId] : []), ...hr])].filter((x) => x !== staffId);
      if (row && fresh.length) {
        await nainaSays(staffId, [`Well done, ${f.first}. ${fresh.map((x) => x.label).join(" and ")}: complete.${f.next ? `\n\nYour next step: ${f.next.label}.\n${f.next.how}\nOpen: ${f.next.href}` : `\n\nYou have completed all your first steps. Excellent work.`}`]);
        if (!f.next) await notify(bosses, `${f.name} (new joiner) has completed all first steps.`, "employees");
      }
      if (workday && f.next && f.day === 1 && minute >= NUDGE_AT && memo.noon !== today) {
        next.noon = today;
        const txt = courseNotStarted(f)
          ? `Hello ${f.first}, a gentle reminder: please start the Sales Training course today, as it should be completed within the day. Open My Sales Training and select "Start today's training".\n/staff/hrms/training\n\nIf anything is unclear, reply here and I will help.`
          : `Hello ${f.first}, a gentle reminder: ${f.done} of ${f.total} first steps are complete. Your next step is: ${f.next.label}.\n${f.next.how}\nOpen: ${f.next.href}\n\nIf anything is unclear, reply here and I will help.`;
        await nainaSays(staffId, [txt]);
        await notify([staffId], `Reminder from Naina: next step, ${f.next.label}.`, "chat");
      }
      if (workday && f.day === 1 && minute >= STUCK_AT && memo.stuck !== today) {
        next.stuck = today;
        if (f.done === 0 || courseNotStarted(f)) await notify(bosses, `${f.name} (joined today) may need help: ${f.done} of ${f.total} first steps done${courseNotStarted(f) ? ", Sales Training not started" : ""}. A quick call would help.`, "employees");
      }
      if (workday && minute >= SUMMARY_AT && memo.eod !== today && (f.next || fresh.length)) {
        next.eod = today;
        const done = f.steps.filter((x) => x.done), left = f.steps.filter((x) => !x.done);
        await nainaSays(staffId, [`Summary of your day, ${f.first}:\n\nCompleted:\n${done.length ? done.map((x) => `✓ ${x.label}`).join("\n") : "Nothing yet"}\n\n${left.length ? `For tomorrow:\n${left.map((x) => `○ ${x.label}${x.detail ? ` (${x.detail})` : ""}`).join("\n")}\n\nPlease start with: ${left[0].label}.` : "All your first steps are complete."}\n\nThank you for your effort today.`]);
        await notify(bosses, `Day ${f.day} summary, ${f.name}: ${f.done} of ${f.total} first steps done${left.length ? `; left: ${left.map((x) => x.label.toLowerCase()).join(", ")}` : ""}.`, "employees");
      }
      if (!row || JSON.stringify(next) !== JSON.stringify(memo)) {
        await db.hrSetting.upsert({ where: { key: memoKey(staffId) }, create: { key: memoKey(staffId), value: next as Prisma.InputJsonValue }, update: { value: next as Prisma.InputJsonValue } });
      }
    }
  } catch (e) {
    log.error("first day tick failed", { err: e });
  }
}

/** The joiner's first day: no attendance, stand-up or work-update calls from Naina (they are still finding their way). */
export const isFirstDay = (joined: Date | null, created: Date, day: string) => (joined ? isoOf(joined) : todayISO(created)) === day;
