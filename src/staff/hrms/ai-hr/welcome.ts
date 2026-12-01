import "server-only";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { seal } from "@/server/vault";
import { addDays, dateOnly, isoOf, todayISO } from "@/lib/dates";
import { TOUR_VIDEOS } from "@/data/tour-videos";
import { loadSettings, notify, type Me } from "../auth";
import { loadConfig } from "./service";

// Naina welcomes a new joiner in Chats → Naina with their first steps, once: who she is (and who their real HR and
// manager are), completing the profile with a professional photo, and for sales staff the product tour, the one-day
// Sales Academy and how to call leads. Sent on their first HRMS visit within a month of joining, while Naina is on.

const JOINED_WITHIN_DAYS = 30;
const done = new Set<string>(); // per server: people already checked
const keyOf = (staffId: string) => `welcome:${staffId}`;

/** The 26 parts of the official Medoro Pharmacy product tour, with their public pages. */
const tourParts = () => TOUR_VIDEOS.filter((v) => v.kind === "part" && (v.product ?? "pharmacy") === "pharmacy").sort((a, b) => (a.part ?? 0) - (b.part ?? 0));

/** The messages, one chat bubble each. Links are site paths: the chat makes them clickable. */
export function welcomeMessages(i: { first: string; org: string; hr: string[]; manager: string; sales: boolean }) {
  const hr = i.hr.length ? i.hr.join(", ") : "the HR team";
  const total = i.sales ? 4 : 1;
  const msgs = [
    `Dear ${i.first},\n\nWelcome to ${i.org}. We are pleased to have you on the team.\n\nI am Naina, the AI assistant for HR, managers and team leads. Please note that I am an AI, not a member of staff. Your HR contact is ${hr}${i.manager ? `, and your reporting manager is ${i.manager}` : ""}. For any decision or personal matter, please speak to them directly.\n\nYou may message me here at any time about leave, attendance, payslips or how to use the HRMS, or ask me to connect you with HR.\n\nPlease complete the following ${total === 1 ? "step" : `${total} steps`} in order.`,
    `Step 1 of ${total}: Complete your profile\n\n1. Profile photo: upload a professional photo with a plain white background, formal attire and the company logo. You may refer to your colleagues' profile photos in Chats, and use ChatGPT to prepare yours from a clear photograph.\n2. Details: fill in all sections, including personal details, address, bank account and emergency contact.\n\nMy profile: /staff/hrms/profile`,
  ];
  if (i.sales) {
    msgs.push(
      `Step 2 of 4: Watch the Medoro product tour\n\nPlease watch the complete tour in My Sales Training, under Product Tour. Only videos watched there count towards your certification.\n/staff/hrms/training?tab=tour\n\nFor reference, the full tour and each part are also available below.\nComplete product tour: /videos/complete-product-tour\n${tourParts().map((v) => `${v.title}: /videos/${v.slug}`).join("\n")}`,
      `Step 3 of 4: Complete the Sales Training course\n\nThe course must be completed within one day. Open My Sales Training and select "Start today's training"; your timetable begins at that moment. Complete all lessons, quizzes and the practical assessments (mock call and product demonstration) on the same day. A certificate is issued on passing.\n\nMy Sales Training: /staff/hrms/training`,
      `Step 4 of 4: Calling your leads\n\nYour assigned pharmacies are listed in My Leads: /staff/hrms/slleads\n\nPlease follow this process for every call:\n1. Open the lead and select Call (or WhatsApp, if the customer prefers).\n2. Greet the customer by name, introduce yourself and ${i.org}, and confirm it is a convenient time.\n3. Understand their business: billing, stock and expiry management, number of counters and current software.\n4. Explain clearly how Medoro addresses their needs. Do not offer prices or discounts beyond the approved pricing.\n5. Agree a next step: a demo or a trial, with a follow-up date.\n6. Select Log call immediately after the call. Record the outcome, set the follow-up date and update the stage in Lead Tracker: /staff/hrms/slboard\n\nPlease begin each day with your Today and Overdue follow-ups.\n\nIf you need any help, message me here or contact ${hr}. We wish you every success in your new role.`,
    );
  } else {
    msgs.push(`That is all for now. Your reporting manager will share your work plan. If you need any help, message me here or contact ${hr}. We wish you every success in your new role.`);
  }
  return msgs;
}

/** Sends the welcome once, the first time a new joiner opens the HRMS. Never throws into a page. */
export async function welcomeIfNew(me: Me, sales: boolean) {
  if (done.has(me.id) || me.role === "admin") return false;
  try {
    if (await db.aiHrCall.findUnique({ where: { eventKey: keyOf(me.id) }, select: { id: true } })) { done.add(me.id); return false; }
    // Naina's chat is hidden while she is switched off: wait (not marked done), and send once she is on.
    if (!(await loadConfig()).enabled) return false;
    const u = await db.staffUser.findUnique({ where: { id: me.id }, select: { name: true, createdAt: true, hr: { select: { joinDate: true, managerId: true } } } });
    const joined = u?.hr?.joinDate ? isoOf(u.hr.joinDate) : u ? todayISO(u.createdAt) : "";
    if (!u || !joined || joined < addDays(todayISO(), -JOINED_WITHIN_DAYS)) { done.add(me.id); return false; }
    const [settings, hrPeople, manager] = await Promise.all([
      loadSettings(),
      db.staffUser.findMany({ where: { kind: "team", status: "active", deletedAt: null, id: { not: me.id }, role: { not: "super_admin" }, hr: { role: "hr" } }, select: { name: true }, orderBy: { name: "asc" }, take: 3 }),
      u.hr?.managerId ? db.staffUser.findUnique({ where: { id: u.hr.managerId }, select: { name: true } }) : null,
    ]);
    const msgs = welcomeMessages({ first: u.name.split(/\s+/)[0], org: settings.company.name || "Medoro", hr: hrPeople.map((p) => p.name), manager: manager?.name ?? "", sales });
    const now = Date.now();
    await db.aiHrCall.create({ data: {
      staffId: me.id, reason: "welcome", day: dateOnly(todayISO()), eventKey: keyOf(me.id), status: "completed", maxAttempts: 0, createdBy: "system",
      startedAt: new Date(now), endedAt: new Date(now), context: { topic: "Welcome and first steps" },
      // A second apart, so they read in order.
      turns: { create: msgs.map((t, seq) => ({ seq, who: "ai", textSealed: new Uint8Array(seal(t)), lang: "en", at: new Date(now + seq * 1000) })) },
    } }).catch((e: unknown) => { if ((e as { code?: string }).code !== "P2002") throw e; }); // sent by another request just now
    done.add(me.id);
    await notify([me.id], "Welcome to the team. Naina has sent your onboarding steps in Chats → Naina.", "chat");
    return true;
  } catch (e) {
    log.error("naina welcome failed", { err: e });
    return false;
  }
}
