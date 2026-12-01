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
  const msgs = [
    `Hi ${i.first}! 👋 Welcome to ${i.org}.\n\nI'm Naina, the AI assistant for HR, your manager and team lead. I'm not a person: your real HR is ${hr}${i.manager ? ` and your reporting manager is ${i.manager}` : ""}. Ask me anything here at any time (leave, attendance, payslips, how to do something in the HRMS), or ask me for a person in HR.\n\nHere are your first steps, in order 👇`,
    `Step 1 · Complete your profile\n\n• Put a professional profile photo (DP): a clear photo of your face, plain white background, formal clothes, with the company logo. Look at your colleagues' photos in Chats for reference, and use ChatGPT to help you make yours from a normal photo.\n• Fill in every detail: personal, address, bank and emergency contact.\n\nOpen My profile: /staff/hrms/profile`,
  ];
  if (i.sales) {
    msgs.push(
      `Step 2 · Watch the full Medoro product tour\n\nWatch it inside My Sales Training → Product Tour, so every chapter counts towards your certificate: /staff/hrms/training?tab=tour\n\nThe complete tour in one video: /videos/complete-product-tour\n\nOr part by part:\n${tourParts().map((v) => `${v.title}: /videos/${v.slug}`).join("\n")}`,
      `Step 3 · Finish the Sales Training course in one day\n\nOpen My Sales Training and press "Start today's training": your timetable starts then. Do the lessons, quizzes and practicals (mock call and demo) the same day. You get a certificate when you pass.\n\n/staff/hrms/training`,
      `Step 4 · How to call your leads\n\nYour pharmacies are in My Leads: /staff/hrms/slleads\n\n1. Open a lead and press Call (or WhatsApp first if they asked).\n2. Greet them by name, say you're from ${i.org}, and ask if it's a good time.\n3. Ask about their shop: billing, stock, expiry, how many counters, what software they use now.\n4. Explain how Medoro solves their problem, in simple words. Never promise a price or discount yourself.\n5. Book a demo or a trial and agree a follow-up date.\n6. Press Log call right away: write what was said, set the next follow-up date and move the stage in Lead Tracker: /staff/hrms/slboard\n\nCall your Today and Overdue follow-ups first every morning. Ask me if you get stuck. All the best! 💪`,
    );
  } else {
    msgs.push(`That's it for now. Your manager will share your work plan. Ask me here any time if you need help. All the best! 💪`);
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
    await notify([me.id], "Naina sent you your first steps. Open Chats → Naina.", "chat");
    return true;
  } catch (e) {
    log.error("naina welcome failed", { err: e });
    return false;
  }
}
