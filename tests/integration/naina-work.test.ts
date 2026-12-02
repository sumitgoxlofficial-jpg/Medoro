import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Naina calls people who are offline in the HRMS, takes work updates (daily and on request), emails a missed call,
// and a call back from that email restarts the missed conversation. Against a real PostgreSQL.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers({ "x-forwarded-for": "10.0.0.7" }) }));
vi.mock("next/navigation", () => ({ redirect: (u: string) => { throw new Error("redirect " + u); } }));
const mail = vi.hoisted(() => ({ on: true, sent: [] as { to: string; subject: string; text: string }[] }));
vi.mock("@/server/mail", async (orig) => ({ ...(await orig<typeof import("@/server/mail")>()), mailEnabled: () => mail.on, sendMail: async (m: { to: string; subject: string; text: string }) => { mail.sent.push(m); } }));

import { db } from "@/server/db";
import { invalidateSettings, loadPerms, type Me } from "@/staff/hrms/auth";
import { DEFAULT_SETTINGS } from "@/staff/hrms/constants";
import * as svc from "@/staff/hrms/ai-hr/service";
import { dateOnly } from "@/lib/dates";
import { resetDb } from "./helpers";

let hr: Me, mgr: Me, a: Me, b: Me, c: Me, d: Me;
const me = async (id: string): Promise<Me> => {
  const u = await db.staffUser.findUniqueOrThrow({ where: { id }, include: { hr: true } });
  return { id, empNo: u.empNo, name: u.name, first: u.name.split(" ")[0], email: u.email, staffRole: u.role, role: u.role === "super_admin" ? "admin" : u.hr!.role, perms: await loadPerms(), sessionId: "t", phone: u.phone, personalEmail: "", dept: "", designation: "", photo: null, mustChangePassword: false, profileDone: true, docsAccepted: true, kycSubmitted: true, kycSkipped: false, kycVerified: true };
};
let n = 0;
const mk = async (name: string, role: "hr" | "employee", extra: Record<string, unknown> = {}) => (await db.staffUser.create({ data: { empNo: `MS-${800 + ++n}`, name, email: `${name.split(" ")[0].toLowerCase()}${n}@medoro.in`, kind: "team", phone: "94100000" + String(n).padStart(2, "0"), role: "employee", status: "active", hr: { create: { role, profileDone: true, joinDate: new Date("2025-01-06"), createdAt: new Date("2025-01-06"), ...extra } } } })).id;
const at = (iso: string) => vi.setSystemTime(new Date(iso));
const DAY = "2026-12-02"; // Wednesday
const ist = (hhmm: string) => `${DAY}T${hhmm}:00+05:30`;
const callsOf = (staffId: string) => db.aiHrCall.findMany({ where: { staffId }, orderBy: { createdAt: "asc" } });
const checkIn = (staffId: string, hhmm: string) => db.hrAttendance.create({ data: { staffId, day: dateOnly(DAY), inAt: new Date(ist(hhmm)), status: "present" } });
const seen = (staffId: string, hhmm: string, presence = "active") => db.hrProfile.update({ where: { staffId }, data: { presence, presenceAt: new Date(ist(hhmm)) } });

describe("Naina: offline, work updates, missed calls", () => {
  beforeAll(async () => {
    process.env.APP_URL = "https://hr.example.in";
    await resetDb();
    await db.hrSetting.upsert({ where: { key: "settings" }, update: { value: { ...DEFAULT_SETTINGS, lateAfter: "10:00", weekOff: [0, 6] } }, create: { key: "settings", value: { ...DEFAULT_SETTINGS, lateAfter: "10:00", weekOff: [0, 6] } } }); invalidateSettings();
    hr = await me(await mk("Hema HR", "hr"));
    mgr = await me(await mk("Manoj Manager", "employee"));
    a = await me(await mk("Anita Away", "employee", { managerId: mgr.id }));
    b = await me(await mk("Bharat Busy", "employee"));
    c = await me(await mk("Chetan Break", "employee"));
    d = await me(await mk("Divya Daily", "employee"));
    // The stand-up and task follow-up have their own tests at the end.
    const cfg = { ...svc.DEFAULT_CONFIG, enabled: true, llmAssist: false, standup: { enabled: false, afterMin: 20 }, taskFollowup: { enabled: false, at: "11:30" } };
    await db.hrSetting.upsert({ where: { key: "aiHr" }, update: { value: cfg }, create: { key: "aiHr", value: cfg } });
    for (const x of [hr, mgr, a, b, c, d]) await checkIn(x.id, "09:58");
  });
  afterEach(() => vi.useRealTimers());

  it("calls someone checked in but offline in the HRMS; online people and people on a break aren't called", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await seen(a.id, "10:05", "offline"); await seen(b.id, "10:39"); await seen(c.id, "10:00", "break"); await seen(d.id, "10:39"); await seen(hr.id, "10:39"); await seen(mgr.id, "10:39");
    at(ist("10:20")); await svc.detect();
    expect(await callsOf(a.id)).toHaveLength(0); // not 30 minutes yet
    at(ist("10:40")); await svc.detect(); await svc.detect();
    expect((await callsOf(a.id)).map((x) => x.reason)).toEqual(["offline"]);
    for (const x of [b, c, d]) expect(await callsOf(x.id)).toHaveLength(0);
  });

  it("an unanswered call sends one 'Naina called you, call her back' email", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    mail.sent = [];
    at(ist("10:41")); await svc.dispatch();
    expect(mail.sent).toHaveLength(0); // ringing now
    at(ist("11:02")); await svc.dispatch(); // the first ring went unanswered
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: a.email });
    expect(mail.sent[0].subject).toMatch(/Naina.*called you.*call her back/i);
    expect(mail.sent[0].text).toMatch(/hr\.example\.in\/staff\/hrms\/chat\?c=naina/);
    expect(mail.sent[0].text).toMatch(/being offline/);
    at(ist("11:23")); await svc.dispatch();
    at(ist("11:44")); await svc.dispatch();
    expect((await callsOf(a.id))[0].status).toBe("no_answer");
    expect(mail.sent).toHaveLength(1); // once per call
  });

  it("calling Naina back restarts the missed conversation; the update goes to the manager", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at(ist("11:50"));
    const { id } = await svc.nainaConversation(a);
    const call = await db.aiHrCall.findUniqueOrThrow({ where: { id } });
    expect(call).toMatchObject({ reason: "offline", status: "in_progress", createdBy: "callback" });
    await svc.sendTurn(a, id, { text: "haan" });
    const r1 = await svc.sendTurn(a, id, { text: "client visit par thi, abhi office wapas aa rahi hoon" });
    expect(r1.reply).toMatch(/dikkat|rukawat|problem ya blocker/);
    expect((await svc.sendTurn(a, id, { text: "nahi sab theek hai" })).done).toBe(true);
    const row = await db.aiHrCall.findUniqueOrThrow({ where: { id }, include: { response: true } });
    expect(row.response).toMatchObject({ employeeResponse: "work_update" });
    expect(row.response!.summary).toMatch(/client visit/);
    const note = await db.hrNotification.findFirst({ where: { staffId: mgr.id, screen: "aihr" }, orderBy: { createdAt: "desc" } });
    expect(note?.text ?? "").toMatch(/Anita Away.*client visit/);
    // Calling back again starts a fresh chat, not the same call twice.
    await svc.nainaEnd(a);
    const again = await svc.nainaConversation(a);
    expect((await db.aiHrCall.findUniqueOrThrow({ where: { id: again.id } })).context).toMatchObject({ self: true });
    await svc.nainaEnd(a);
  });

  it("HR or the reporting manager asks for a work update; employees can't ask for everyone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at(ist("12:00"));
    expect(await svc.requestWorkUpdate(mgr, a.id)).toBe(1);
    await expect(svc.requestWorkUpdate(mgr, a.id)).rejects.toThrow(/already asking/);
    await expect(svc.requestWorkUpdate(b, "all")).rejects.toThrow();
    await expect(svc.requestWorkUpdate(b, c.id)).rejects.toThrow(); // not Chetan's manager
    expect(await svc.requestWorkUpdate(hr, "all")).toBe(4); // Manoj, Bharat, Chetan, Divya (Anita already has one; not Hema herself)
    const wu = (await callsOf(a.id)).find((x) => x.reason === "work_update")!;
    await svc.beginCall(a, wu.id);
    await svc.sendTurn(a, wu.id, { text: "haan" });
    await svc.sendTurn(a, wu.id, { text: "aaj vendor ke 4 invoices check kiye, abhi stock report bana rahi hoon" });
    expect((await svc.sendTurn(a, wu.id, { text: "printer kaam nahi kar raha" })).done).toBe(true);
    expect(await db.aiHrAction.findFirst({ where: { callId: wu.id, kind: "work_blocker" } })).toMatchObject({ status: "open" });
    expect(await db.aiHrAction.findFirst({ where: { callId: wu.id, kind: "work_update" } })).toMatchObject({ status: "done" });
  });

  it("the daily work update goes once to everyone still checked in; checking out cancels it", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await db.aiHrCall.deleteMany({ where: { reason: "work_update", status: { not: "completed" } } });
    const e = await me(await mk("Esha Evening", "employee"));
    await checkIn(e.id, "10:00"); await seen(e.id, "15:50");
    at(ist("15:55")); await svc.detect();
    expect((await callsOf(e.id)).some((x) => x.reason === "work_update")).toBe(false); // before 16:00
    await seen(e.id, "16:04");
    at(ist("16:05")); await svc.detect(); await svc.detect();
    expect((await callsOf(e.id)).filter((x) => x.reason === "work_update")).toHaveLength(1);
    await db.hrAttendance.update({ where: { staffId_day: { staffId: e.id, day: dateOnly(DAY) } }, data: { outAt: new Date(ist("16:06")) } });
    at(ist("16:07")); await svc.dispatch();
    expect((await callsOf(e.id)).find((x) => x.reason === "work_update")).toMatchObject({ status: "cancelled", suppressReason: "The employee checked out." });
  });

  it("team lead: a morning stand-up after check-in; the plan goes to the manager", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const cfg = { ...svc.DEFAULT_CONFIG, enabled: true, llmAssist: false, rules: { ...svc.DEFAULT_CONFIG.rules, offline: { enabled: false, afterMin: 30 } }, workUpdate: { enabled: false, at: "16:00" }, taskFollowup: { enabled: false, at: "11:30" } };
    await db.hrSetting.update({ where: { key: "aiHr" }, data: { value: cfg } });
    const f = await me(await mk("Farah Fresh", "employee", { managerId: mgr.id }));
    await db.hrAttendance.create({ data: { staffId: f.id, day: dateOnly(DAY), inAt: new Date(ist("16:30")), status: "late" } });
    at(ist("16:40")); await svc.detect();
    expect(await callsOf(f.id)).toHaveLength(0); // 10 minutes after check-in
    at(ist("16:51")); await svc.detect(); await svc.detect();
    const su = (await callsOf(f.id)).filter((x) => x.reason === "standup");
    expect(su).toHaveLength(1);
    const open = await svc.beginCall(f, su[0].id);
    expect(open.turns[0].text).toMatch(/Naina.*\bAI\b/);
    await svc.sendTurn(f, su[0].id, { text: "haan" });
    await svc.sendTurn(f, su[0].id, { text: "aaj GST return aur vendor reconciliation khatam karni hai" });
    expect((await svc.sendTurn(f, su[0].id, { text: "nahi koi dikkat nahi" })).done).toBe(true);
    const note = await db.hrNotification.findFirst({ where: { staffId: mgr.id, text: { contains: "plan for today" } } });
    expect(note?.text).toMatch(/Farah Fresh.*GST return/);
  });

  it("manager: follows up on the most overdue task, marks it done only after a yes, and tells the assigner", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const cfg = { ...svc.DEFAULT_CONFIG, enabled: true, llmAssist: false, rules: { ...svc.DEFAULT_CONFIG.rules, offline: { enabled: false, afterMin: 30 } }, workUpdate: { enabled: false, at: "16:00" }, standup: { enabled: false, afterMin: 20 }, taskFollowup: { enabled: true, at: "11:30" } };
    await db.hrSetting.update({ where: { key: "aiHr" }, data: { value: cfg } });
    const g = await me(await mk("Gita Tasks", "employee", { managerId: mgr.id }));
    await db.hrAttendance.create({ data: { staffId: g.id, day: dateOnly(DAY), inAt: new Date(ist("09:55")), status: "present" } });
    const low = await db.hrTask.create({ data: { title: "Tidy shared drive", assigneeId: g.id, byId: hr.id, due: dateOnly("2026-11-20"), priority: "Low" } });
    const high = await db.hrTask.create({ data: { title: "Vendor price list", assigneeId: g.id, byId: hr.id, due: dateOnly("2026-11-28"), priority: "High" } });
    await db.hrTask.create({ data: { title: "Due later", assigneeId: g.id, byId: hr.id, due: dateOnly("2026-12-09"), priority: "High" } });
    at(ist("11:00")); await svc.detect();
    expect((await callsOf(g.id)).some((x) => x.reason === "task_followup")).toBe(false); // before 11:30
    at(ist("16:55")); await svc.detect(); await svc.detect();
    const tf = (await callsOf(g.id)).filter((x) => x.reason === "task_followup");
    expect(tf).toHaveLength(1);
    expect(tf[0].context).toMatchObject({ task: { id: high.id, title: "Vendor price list" } }); // High priority first
    const open = await svc.beginCall(g, tf[0].id);
    expect(open.turns[0].text).toMatch(/Vendor price list/);
    await svc.sendTurn(g, tf[0].id, { text: "haan" });
    const q = await svc.sendTurn(g, tf[0].id, { text: "haan ho gaya" });
    expect(q.reply).toMatch(/done mark kar doon/);
    expect((await db.hrTask.findUniqueOrThrow({ where: { id: high.id } })).status).toBe("open"); // not before the yes
    expect((await svc.sendTurn(g, tf[0].id, { text: "haan kar do" })).done).toBe(true);
    expect(await db.hrTask.findUniqueOrThrow({ where: { id: high.id } })).toMatchObject({ status: "done", col: "done" });
    expect((await db.hrTask.findUniqueOrThrow({ where: { id: low.id } })).status).toBe("open");
    for (const who of [mgr.id, hr.id]) expect((await db.hrNotification.findFirst({ where: { staffId: who, text: { contains: "Vendor price list" } } }))?.text).toMatch(/Gita Tasks finished/);
  });

  it("team lead: the manager hears when someone is running late, with the reason; Naina lists your own tasks in a chat", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const h = await me(await mk("Harish Late", "employee", { managerId: mgr.id }));
    await db.hrTask.create({ data: { title: "Monthly stock report", assigneeId: h.id, byId: hr.id, due: dateOnly("2026-12-05") } });
    at(ist("17:00"));
    const id = await svc.startManualCall(hr, h.id, "check");
    await db.aiHrCall.update({ where: { id }, data: { reason: "late" } });
    await svc.beginCall(h, id);
    await svc.sendTurn(h, id, { text: "haan" });
    const w = await svc.sendTurn(h, id, { text: "aa raha hoon, 6 baje tak" });
    expect(w.reply).toMatch(/wajah/);
    expect((await svc.sendTurn(h, id, { text: "bike puncture ho gayi thi" })).done).toBe(true);
    const n = await db.hrNotification.findFirst({ where: { staffId: mgr.id, text: { contains: "Harish Late" } } });
    expect(n?.text).toMatch(/running late, expected by 18:00/);
    // In a chat Harish starts, "mere tasks" lists his own open tasks only.
    at(ist("17:05"));
    await svc.nainaSend(h, "mere pending tasks kya hain?");
    const thread = await svc.nainaThread(h);
    const last = thread.at(-1)!.turns.at(-1)!.text;
    expect(last).toMatch(/Monthly stock report/);
    expect(last).not.toMatch(/Vendor price list/);
  });
});
