import "server-only";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { seal } from "@/server/vault";
import { addDays, dateOnly, isoOf, todayISO } from "@/lib/dates";
import { TOUR_VIDEOS } from "@/data/tour-videos";
import { loadSettings, notify, type Me } from "../auth";
import { loadConfig } from "./service";
import { syncChannels } from "../chat";
import { NAINA_SENDER } from "../chat-shared";
import { startMemo } from "./first-day";

// Naina welcomes a new joiner in Chats → Naina with their first steps, once: who she is (and who their real HR and
// manager are), completing the profile with a professional photo, and for sales staff the product tour, the one-day
// Sales Academy and how to call leads. Sent on their first HRMS visit within a month of joining, while Naina is on.
// Naina also says "Please welcome …" in their team channel.

const JOINED_WITHIN_DAYS = 30;
const done = new Set<string>(); // per server: people already checked
const keyOf = (staffId: string) => `welcome:${staffId}`;

/** The 26 parts of the official Medoro Pharmacy product tour, with their public pages. */
const tourParts = () => TOUR_VIDEOS.filter((v) => v.kind === "part" && (v.product ?? "pharmacy") === "pharmacy").sort((a, b) => (a.part ?? 0) - (b.part ?? 0));

/** The messages, one chat bubble each. Links are site paths: the chat makes them clickable. */
export function welcomeMessages(i: { first: string; org: string; hr: string[]; manager: string; sales: boolean; checkin?: boolean }) {
  const hr = i.hr.length ? i.hr.join(", ") : "the HR team";
  const steps: [string, string][] = [
    ...(i.checkin ? [["Check in for the day", `Please check in when you start work, using the Check in button at the top of the HRMS (with a selfie if asked). Check in every working day, and check out when you finish.\n\nMy attendance: /staff/hrms/attendance`] as [string, string]] : []),
    ["Complete your profile", `1. Profile photo: upload a professional photo with a plain white background, formal attire and the company logo. You may refer to your colleagues' profile photos in Chats, and use ChatGPT to prepare yours from a clear photograph.\n2. Details: fill in all sections, including personal details, address, bank account and emergency contact.\n\nMy profile: /staff/hrms/profile`],
    ...(i.sales ? [
      ["Watch the Medoro product tour", `Please watch the complete tour in My Sales Training, under Product Tour. Only videos watched there count towards your certification.\n/staff/hrms/training?tab=tour\n\nFor reference, the full tour and each part are also available below.\nComplete product tour: /videos/complete-product-tour\n${tourParts().map((v) => `${v.title}: /videos/${v.slug}`).join("\n")}`],
      ["Complete the Sales Training course", `The course must be completed within one day. Open My Sales Training and select "Start today's training"; your timetable begins at that moment. Complete all lessons, quizzes and the practical assessments (mock call and product demonstration) on the same day. A certificate is issued on passing.\n\nMy Sales Training: /staff/hrms/training`],
      ["Calling your leads", `Your assigned pharmacies are listed in My Leads: /staff/hrms/slleads\n\nPlease follow this process for every call:\n1. Open the lead and select Call (or WhatsApp, if the customer prefers).\n2. Greet the customer by name, introduce yourself and ${i.org}, and confirm it is a convenient time.\n3. Understand their business: billing, stock and expiry management, number of counters and current software.\n4. Explain clearly how Medoro addresses their needs. Do not offer prices or discounts beyond the approved pricing.\n5. Agree a next step: a demo or a trial, with a follow-up date.\n6. Select Log call immediately after the call. Record the outcome, set the follow-up date and update the stage in Lead Tracker: /staff/hrms/slboard\n\nPlease begin each day with your Today and Overdue follow-ups.`],
    ] as [string, string][] : []),
  ];
  const total = steps.length;
  return [
    `Dear ${i.first},\n\nWelcome to ${i.org}. We are pleased to have you on the team.\n\nI am Naina, the AI assistant for HR, managers and team leads. Please note that I am an AI, not a member of staff. Your HR contact is ${hr}${i.manager ? `, and your reporting manager is ${i.manager}` : ""}. For any decision or personal matter, please speak to them directly.\n\nYou may message me here at any time about leave, attendance, payslips or how to use the HRMS, or ask me to connect you with HR.\n\nPlease complete the following ${total === 1 ? "step" : `${total} steps`} in order. Your dashboard shows a "Your first day" checklist that ticks each step as you complete it. At any time, type "next" here and I will tell you your next step, or type "Hindi" for the steps in Hinglish.`,
    ...steps.map(([title, body], k) => `Step ${k + 1} of ${total}: ${title}\n\n${body}`),
    `That is all for now.${i.sales ? "" : " Your reporting manager will share your work plan."} If you need any help, message me here or contact ${hr}. We wish you every success in your new role.`,
  ];
}

/** "Please welcome …" in the joiner's team channel, from Naina (marked as an automatic message). Once; never throws. */
async function teamWelcome(staffId: string, name: string, dept: string, designation: string, org: string) {
  try {
    if (!dept) return;
    await syncChannels(true);
    const chat = await db.hrChat.findUnique({ where: { sysKey: `dept:${dept}` }, select: { id: true } });
    if (!chat || !(await db.hrChatMember.findUnique({ where: { chatId_staffId: { chatId: chat.id, staffId } } }))) return;
    const first = name.split(/\s+/)[0];
    const body = `Please join me in welcoming ${name}, who joins the ${dept} team${designation ? ` as ${designation}` : ""} at ${org}.\n\n${first}, welcome aboard. Your colleagues here are happy to help with any question. Team, please say hello and help ${first} settle in.`;
    const m = await db.hrChatMessage.create({ data: { chatId: chat.id, senderId: NAINA_SENDER, kind: "text", body: new Uint8Array(seal(body)) }, select: { createdAt: true } });
    await db.hrChat.update({ where: { id: chat.id }, data: { lastAt: m.createdAt } });
  } catch (e) {
    log.warn("naina team welcome failed", { err: e });
  }
}

/** Sends the welcome once, the first time a new joiner opens the HRMS. Never throws into a page. */
export async function welcomeIfNew(me: Me, sales: boolean) {
  if (done.has(me.id) || me.role === "admin") return false;
  try {
    if (await db.aiHrCall.findUnique({ where: { eventKey: keyOf(me.id) }, select: { id: true } })) { done.add(me.id); return false; }
    // Naina's chat is hidden while she is switched off: wait (not marked done), and send once she is on.
    if (!(await loadConfig()).enabled) return false;
    const u = await db.staffUser.findUnique({ where: { id: me.id }, select: { name: true, createdAt: true, hr: { select: { joinDate: true, managerId: true, dept: true, designation: true } } } });
    const joined = u?.hr?.joinDate ? isoOf(u.hr.joinDate) : u ? todayISO(u.createdAt) : "";
    if (!u || !joined || joined < addDays(todayISO(), -JOINED_WITHIN_DAYS)) { done.add(me.id); return false; }
    const [settings, hrPeople, manager] = await Promise.all([
      loadSettings(),
      db.staffUser.findMany({ where: { kind: "team", status: "active", deletedAt: null, id: { not: me.id }, role: { not: "super_admin" }, hr: { role: "hr" } }, select: { name: true }, orderBy: { name: "asc" }, take: 3 }),
      u.hr?.managerId ? db.staffUser.findUnique({ where: { id: u.hr.managerId }, select: { name: true } }) : null,
    ]);
    const org = settings.company.name || "Medoro";
    const msgs = welcomeMessages({ first: u.name.split(/\s+/)[0], org, hr: hrPeople.map((p) => p.name), manager: manager?.name ?? "", sales, checkin: settings.checkin });
    const now = Date.now();
    const sent = await db.aiHrCall.create({ data: {
      staffId: me.id, reason: "welcome", day: dateOnly(todayISO()), eventKey: keyOf(me.id), status: "completed", maxAttempts: 0, createdBy: "system",
      startedAt: new Date(now), endedAt: new Date(now), context: { topic: "Welcome and first steps" },
      // A second apart, so they read in order.
      turns: { create: msgs.map((t, seq) => ({ seq, who: "ai", textSealed: new Uint8Array(seal(t)), lang: "en", at: new Date(now + seq * 1000) })) },
    } }).then(() => true, (e: unknown) => { if ((e as { code?: string }).code !== "P2002") throw e; return false; }); // false: sent by another request just now
    done.add(me.id);
    if (!sent) return false;
    await startMemo(me.id); // so steps already done aren't congratulated
    await teamWelcome(me.id, u.name, u.hr?.dept ?? "", u.hr?.designation ?? "", org);
    await notify([me.id], "Welcome to the team. Naina has sent your onboarding steps in Chats → Naina.", "chat");
    return true;
  } catch (e) {
    log.error("naina welcome failed", { err: e });
    return false;
  }
}
