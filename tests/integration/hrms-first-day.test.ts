import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers({ "x-forwarded-for": "10.0.0.12", "user-agent": "vitest" }),
}));
vi.mock("next/navigation", () => ({ redirect: (u: string) => { throw new Error("redirect " + u); } }));

import { db } from "@/server/db";
import { invalidateSettings, loadPerms, type Me } from "@/staff/hrms/auth";
import { DEFAULT_SETTINGS } from "@/staff/hrms/constants";
import * as svc from "@/staff/hrms/ai-hr/service";
import { firstDay, firstDayTick } from "@/staff/hrms/ai-hr/first-day";
import { welcomeIfNew } from "@/staff/hrms/ai-hr/welcome";
import { chatMessages } from "@/staff/hrms/chat";
import { dateOnly } from "@/lib/dates";
import { resetDb } from "./helpers";

// A new joiner's first day: the checklist, "what next?" in Naina's chat, no Naina calls on day one, nudges and
// congratulations, the stuck alert and day summary for their manager and HR, and Naina's welcome in the team channel.
const DAY = "2026-12-01"; // a Tuesday
const ist = (hhmm: string) => new Date(`${DAY}T${hhmm}:00+05:30`);
const at = (hhmm: string) => vi.setSystemTime(ist(hhmm));
const mkMe = async (id: string): Promise<Me> => { const u = await db.staffUser.findUniqueOrThrow({ where: { id }, include: { hr: true } }); return { id, empNo: u.empNo, name: u.name, first: u.name.split(" ")[0], email: u.email, staffRole: u.role, role: u.hr!.role, perms: await loadPerms(true), sessionId: "t", phone: u.phone, personalEmail: "", dept: u.hr!.dept, designation: "", photo: null, mustChangePassword: false, profileDone: true, docsAccepted: true, kycSubmitted: true, kycSkipped: false, kycVerified: true }; };
let n = 0;
const mk = (name: string, role: "employee" | "hr" | "sales", dept: string, joined: string, managerId: string | null = null) =>
  db.staffUser.create({ data: { empNo: `MS-6${++n}`, name, email: `${name.split(" ")[0].toLowerCase()}${n}@medoro.in`, kind: "team", phone: `98440000${n}0`, role: role === "sales" ? "sales" : "employee", status: "active", hr: { create: { role, dept, designation: role === "sales" ? "Sales Executive" : "", joinDate: dateOnly(joined), createdAt: new Date(`${joined}T03:00:00Z`), managerId, profileDone: true, docsAcceptedAt: new Date() } } } });
const lastNaina = async (staffId: string) => { const c = await db.aiHrCall.findFirst({ where: { staffId, eventKey: { startsWith: "firststeps:" } }, orderBy: { createdAt: "desc" }, include: { turns: { orderBy: { seq: "asc" } } } }); return c ? (await svc.nainaThread(await mkMe(staffId))).find((x) => x.id === c.id)!.turns.map((t) => t.text) : []; };

let hrId: string, lead: string, sales: Me, ops: Me;
beforeAll(async () => {
  await resetDb();
  vi.useFakeTimers({ toFake: ["Date"] }); at("09:30");
  await db.hrSetting.upsert({ where: { key: "settings" }, update: { value: { ...DEFAULT_SETTINGS, weekOff: [0, 6] } }, create: { key: "settings", value: { ...DEFAULT_SETTINGS, weekOff: [0, 6] } } }); invalidateSettings();
  await db.hrSetting.upsert({ where: { key: "aiHr" }, update: { value: { ...svc.DEFAULT_CONFIG, enabled: true, llmAssist: false } }, create: { key: "aiHr", value: { ...svc.DEFAULT_CONFIG, enabled: true, llmAssist: false } } });
  hrId = (await mk("Hema Kapoor", "hr", "HR", "2024-01-01")).id;
  lead = (await mk("Soumya Kumari", "employee", "Sales", "2024-01-01")).id;
  sales = await mkMe((await mk("Sakshi Choudhary", "sales", "Sales", DAY, lead)).id);
  ops = await mkMe((await mk("Omkar Ops", "employee", "Operations", DAY)).id);
});
afterAll(() => vi.useRealTimers());

describe("A new joiner's first day", () => {
  it("lists their steps, worked out from their records", async () => {
    const f = (await firstDay(sales.id))!;
    expect(f.steps.map((s) => s.id)).toEqual(["checkin", "photo", "details", "tour", "course", "leads"]);
    expect(f).toMatchObject({ done: 0, total: 6, day: 1, sales: true });
    expect(f.next?.id).toBe("checkin");
    expect((await firstDay(ops.id))!.steps.map((s) => s.id)).toEqual(["checkin", "photo", "details"]);
    expect(await firstDay(hrId)).toBeNull(); // long-time staff have no checklist
  });

  it("welcomes them in the team channel from Naina, once", async () => {
    expect(await welcomeIfNew(sales, true)).toBe(true);
    const ch = await db.hrChat.findUniqueOrThrow({ where: { sysKey: "dept:Sales" } });
    const msgs = (await chatMessages(await mkMe(lead), ch.id, null, false)).msgs;
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ by: "Naina (AI assistant)" });
    expect(msgs[0].body).toMatch(/Please join me in welcoming Sakshi Choudhary, who joins the Sales team as Sales Executive/);
  });

  it("Naina makes no attendance or other calls on their first day", async () => {
    at("11:30"); // past the late and absent rules for everyone who hasn't checked in
    await svc.detect(ist("11:30"));
    expect(await db.aiHrCall.count({ where: { staffId: { in: [sales.id, ops.id] }, eventKey: { not: { startsWith: "welcome:" } } } })).toBe(0);
    expect(await db.aiHrCall.count({ where: { staffId: lead, reason: "absent" } })).toBe(1); // others are still called
  });

  it("answers \"what next?\" with their next step, in Hinglish when asked that way, and all steps on \"Hindi\"", async () => {
    await svc.nainaSend(sales, "What next?");
    let t = await lastNaina(sales.id);
    expect(t[0]).toBe("What next?");
    expect(t[1]).toMatch(/Your next step: Check in for the day\..*Open: \/staff\/hrms\/attendance.*0 of 6 steps complete/s);
    await svc.nainaSend(sales, "ab kya karna hai?");
    t = await lastNaina(sales.id);
    expect(t[1]).toMatch(/Aapka agla step: Aaj ka check-in karein/);
    await svc.nainaSend(sales, "Hindi");
    t = await lastNaina(sales.id);
    expect(t[1]).toMatch(/ye aapke first steps hain.*1\. ○ Aaj ka check-in karein.*6\. ○ Pehli lead call karein/s);
    await svc.nainaSend(await mkMe(hrId), "next"); // not a new joiner: an ordinary chat
    expect(await db.aiHrCall.count({ where: { staffId: hrId, eventKey: { startsWith: "firststeps:" } } })).toBe(0);
  });

  it("congratulates each step done and points to the next one", async () => {
    await db.hrAttendance.create({ data: { staffId: sales.id, day: dateOnly(DAY), inAt: ist("11:40"), status: "late" } });
    await db.hrProfile.update({ where: { staffId: sales.id }, data: { photo: "data:image/png;base64,AAAA" } });
    at("11:45"); await firstDayTick(ist("11:45"));
    const t = await lastNaina(sales.id);
    expect(t[0]).toMatch(/Well done, Sakshi\. Check in for the day and Upload a professional profile photo: complete\..*Your next step: Fill in your profile details/s);
  });

  it("nudges at noon, tells the manager and HR if they're stuck at 3 PM, and sums up the day at 6 PM", async () => {
    at("12:05"); await firstDayTick(ist("12:05"));
    expect((await lastNaina(sales.id))[0]).toMatch(/gentle reminder: please start the Sales Training course today/);
    expect(await db.hrNotification.count({ where: { staffId: sales.id, text: { startsWith: "Reminder from Naina" } } })).toBe(1);
    at("12:10"); await firstDayTick(ist("12:10")); // once a day
    expect(await db.hrNotification.count({ where: { staffId: sales.id, text: { startsWith: "Reminder from Naina" } } })).toBe(1);

    at("15:05"); await firstDayTick(ist("15:05"));
    for (const id of [lead, hrId]) expect(await db.hrNotification.findFirst({ where: { staffId: id, text: { contains: "may need help" } } })).toMatchObject({ text: expect.stringMatching(/Sakshi Choudhary \(joined today\) may need help: 2 of 6 first steps done, Sales Training not started/) });

    at("18:05"); await firstDayTick(ist("18:05"));
    expect((await lastNaina(sales.id))[0]).toMatch(/Summary of your day, Sakshi:.*Completed:\n✓ Check in for the day\n✓ Upload a professional profile photo.*For tomorrow:\n○ Fill in your profile details.*Please start with: Fill in your profile details/s);
    expect(await db.hrNotification.findFirst({ where: { staffId: lead, text: { startsWith: "Day 1 summary" } } })).toMatchObject({ text: expect.stringMatching(/Day 1 summary, Sakshi Choudhary: 2 of 6 first steps done; left: fill in your profile details/) });
  });
});
