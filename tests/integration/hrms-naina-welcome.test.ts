import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers({ "x-forwarded-for": "10.0.0.11", "user-agent": "vitest" }),
}));
vi.mock("next/navigation", () => ({ redirect: (u: string) => { throw new Error("redirect " + u); } }));

import { db } from "@/server/db";
import { loadPerms, type Me } from "@/staff/hrms/auth";
import { nainaThread } from "@/staff/hrms/ai-hr/service";
import { welcomeIfNew } from "@/staff/hrms/ai-hr/welcome";
import { addDays, dateOnly, todayISO } from "@/lib/dates";
import { resetDb } from "./helpers";

// Naina welcomes a new joiner in Chats with their first steps, once.
const mkMe = async (id: string): Promise<Me> => { const u = await db.staffUser.findUniqueOrThrow({ where: { id }, include: { hr: true } }); return { id, empNo: u.empNo, name: u.name, first: u.name.split(" ")[0], email: u.email, staffRole: u.role, role: u.hr!.role, perms: await loadPerms(true), sessionId: "t", phone: u.phone, personalEmail: "", dept: u.hr!.dept, designation: "", photo: null, mustChangePassword: false, profileDone: false, docsAccepted: true, kycSubmitted: true, kycSkipped: false, kycVerified: true }; };
const mk = (n: number, name: string, role: "employee" | "hr" | "sales", dept: string, joined: string, managerId: string | null = null) =>
  db.staffUser.create({ data: { empNo: `MS-5${n}`, name, email: `${name.split(" ")[0].toLowerCase()}@medoro.in`, kind: "team", phone: `98430000${n}0`, role: role === "sales" ? "sales" : "employee", status: "active", hr: { create: { role, dept, joinDate: dateOnly(joined), managerId, profileDone: true, docsAcceptedAt: new Date() } } } });

let hrId: string, lead: string, sales: Me, ops: Me, old: Me;
beforeAll(async () => {
  await resetDb();
  hrId = (await mk(1, "Hema Kapoor", "hr", "HR", "2024-01-01")).id;
  lead = (await mk(2, "Soumya Kumari", "employee", "Sales", "2024-01-01")).id;
  sales = await mkMe((await mk(3, "Sakshi Choudhary", "sales", "Sales", addDays(todayISO(), -3), lead)).id);
  ops = await mkMe((await mk(4, "Omkar Ops", "employee", "Operations", todayISO())).id);
  old = await mkMe((await mk(5, "Veteran Rao", "sales", "Sales", "2025-01-01")).id);
});

describe("Naina welcomes new joiners", () => {
  it("waits while Naina is switched off (her chat is hidden then)", async () => {
    expect(await welcomeIfNew(sales, true)).toBe(false);
    expect(await db.aiHrCall.count()).toBe(0);
    await db.hrSetting.upsert({ where: { key: "aiHr" }, create: { key: "aiHr", value: { enabled: true } }, update: { value: { enabled: true } } });
  });

  it("sends a sales joiner who she is, their real HR and manager, the profile photo, the tour, the course and calling leads", async () => {
    expect(await welcomeIfNew(sales, true)).toBe(true);
    const t = await nainaThread(sales);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ reason: "welcome", status: "completed" });
    const text = t[0].turns.map((x) => x.text);
    expect(text).toHaveLength(7); // intro, 5 steps (check-in is on by default), closing
    expect(text.every((_, i) => t[0].turns[i].who === "ai")).toBe(true);
    expect(text[0]).toMatch(/Dear Sakshi,.*I am Naina.*an AI, not a member of staff.*Your HR contact is Hema Kapoor, and your reporting manager is Soumya Kumari.*"Your first day" checklist.*type "next".*"Hindi"/s);
    expect(text[1]).toMatch(/Step 1 of 5: Check in for the day.*\/staff\/hrms\/attendance/s);
    expect(text[2]).toMatch(/Step 2 of 5.*white background.*company logo.*ChatGPT.*\/staff\/hrms\/profile/s);
    expect(text[3]).toContain("/videos/complete-product-tour");
    expect(text[3].match(/\/videos\/part-/g)).toHaveLength(26);
    expect(text[4]).toMatch(/Step 4 of 5.*one day.*Start today's training.*\/staff\/hrms\/training/s);
    expect(text[5]).toMatch(/Step 5 of 5.*My Leads.*Log call/s);
    expect(text[6]).toMatch(/every success/);
    expect(await db.hrNotification.count({ where: { staffId: sales.id, screen: "chat" } })).toBe(1);
  });

  it("sends it only once", async () => {
    expect(await welcomeIfNew(sales, true)).toBe(false);
    expect(await db.aiHrCall.count({ where: { staffId: sales.id } })).toBe(1);
  });

  it("someone not in sales gets the intro and the profile step only; long-time staff get nothing", async () => {
    expect(await welcomeIfNew(ops, false)).toBe(true);
    const t = (await nainaThread(ops))[0].turns.map((x) => x.text);
    expect(t).toHaveLength(4); // intro, check-in, profile, closing
    expect(t[3]).toMatch(/reporting manager will share your work plan/);
    expect(t.join("\n")).not.toContain("/videos/");
    expect(await welcomeIfNew(old, true)).toBe(false);
    expect(await db.aiHrCall.count({ where: { staffId: old.id } })).toBe(0);
    expect(hrId).toBeTruthy();
  });
});
