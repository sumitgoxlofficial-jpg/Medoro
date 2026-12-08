import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { hashPassword } from "@/server/auth";
import { addDays, dateOnly, isoOf, istMidnight, todayISO } from "@/lib/dates";
import { staffAudit, type Staff } from "@/staff/auth";
import type { OpPartnerMe } from "./auth";
import { MONTH_RE, gstIn, incentive, lineOf, monthEnd, monthStart, nextMonth, payBy, type StatementLine } from "./calc";
import { syncPartnerStaff } from "./identity";
import { APPLICANT_TYPES, TEAM_SIZES } from "./options";

// What a partner can see of a Medoro employee: name, ID, designation, joining date, work phone, attendance and sales
// figures. Never pay, bank, KYC, personal address or chat. Every query is limited to the partner's own active team.

const monthBounds = (month: string) => ({ from: istMidnight(monthStart(month)), to: istMidnight(nextMonth(month) + "-01") });
const mondayOf = (iso: string) => addDays(iso, -((dateOnly(iso).getUTCDay() + 6) % 7));

export async function teamIds(partnerId: string) {
  return (await db.opPartnerEmployee.findMany({ where: { partnerId, active: true }, select: { staffId: true } })).map((r) => r.staffId);
}

async function holidays() {
  return new Set((await db.hrHoliday.findMany({ select: { day: true } })).map((h) => isoOf(h.day)));
}

async function collected(ids: string[], month: string) {
  if (!ids.length) return new Map<string, number>();
  const { from, to } = monthBounds(month);
  const rows = await db.conversionRecord.groupBy({ by: ["staffId"], where: { staffId: { in: ids }, at: { gte: from, lt: to } }, _sum: { amountPaise: true } });
  return new Map(rows.map((r) => [r.staffId, r._sum.amountPaise ?? 0]));
}

// ── Partner side

export async function team(me: OpPartnerMe) {
  const month = todayISO().slice(0, 7), today = todayISO();
  const links = await db.opPartnerEmployee.findMany({ where: { partnerId: me.id, active: true } });
  const ids = links.map((l) => l.staffId);
  const [staff, att, sales, targets] = await Promise.all([
    db.staffUser.findMany({ where: { id: { in: ids } }, select: { id: true, empNo: true, name: true, phone: true, status: true, hr: { select: { designation: true, joinDate: true, presence: true } } } }),
    db.hrAttendance.findMany({ where: { staffId: { in: ids }, day: dateOnly(today) } }),
    collected(ids, month),
    db.opPartnerTarget.findMany({ where: { partnerId: me.id, month, staffId: { in: ids } } }),
  ]);
  return staff.map((u) => {
    const a = att.find((x) => x.staffId === u.id), t = targets.find((x) => x.staffId === u.id), c = sales.get(u.id) ?? 0;
    return {
      id: u.id, empNo: u.empNo, name: u.name, phone: u.phone, designation: u.hr?.designation ?? "", joined: u.hr?.joinDate ? isoOf(u.hr.joinDate) : null,
      active: u.status === "active", assignedAt: isoOf(links.find((l) => l.staffId === u.id)!.assignedAt),
      today: a ? { status: a.status, inAt: a.inAt?.toISOString() ?? null, outAt: a.outAt?.toISOString() ?? null } : null,
      salesPaise: c - gstIn(c), targetPaise: t?.targetPaise ?? 0,
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export async function overview(me: OpPartnerMe) {
  const rows = await team(me), month = todayISO().slice(0, 7);
  const [pendingAck, stmts, notes, cands] = await Promise.all([
    db.opPartnerTarget.count({ where: { partnerId: me.id, ackAt: null, staffId: { in: rows.map((r) => r.id) } } }),
    db.opPartnerStatement.findMany({ where: { partnerId: me.id, status: { not: "draft" } }, orderBy: { month: "desc" }, take: 3 }),
    db.opPartnerNote.count({ where: { partnerId: me.id, status: "open", kind: "escalation" } }),
    db.opPartnerCandidate.count({ where: { partnerId: me.id, status: "recommended" } }),
  ]);
  return {
    month, headcount: rows.length,
    present: rows.filter((r) => r.today && r.today.status !== "absent").length,
    late: rows.filter((r) => r.today?.status === "late").length,
    notIn: rows.filter((r) => !r.today).length,
    targetPaise: rows.reduce((a, r) => a + r.targetPaise, 0), salesPaise: rows.reduce((a, r) => a + r.salesPaise, 0),
    pendingAck, openEscalations: notes, pendingCandidates: cands,
    statements: stmts.map((s) => ({ id: s.id, month: s.month, status: s.status, grossPaise: s.grossPaise })),
    top: [...rows].sort((a, b) => b.salesPaise - a.salesPaise).slice(0, 5).map((r) => ({ name: r.name, salesPaise: r.salesPaise, targetPaise: r.targetPaise })),
  };
}

export async function attendanceMonth(me: OpPartnerMe, monthRaw?: string) {
  const month = monthRaw && MONTH_RE.test(monthRaw) ? monthRaw : todayISO().slice(0, 7);
  const ids = await teamIds(me.id);
  const [staff, rows] = await Promise.all([
    db.staffUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, empNo: true } }),
    db.hrAttendance.findMany({ where: { staffId: { in: ids }, day: { gte: dateOnly(monthStart(month)), lte: dateOnly(monthEnd(month)) } } }),
  ]);
  return {
    month,
    people: staff.sort((a, b) => a.name.localeCompare(b.name)).map((u) => ({
      id: u.id, name: u.name, empNo: u.empNo,
      days: Object.fromEntries(rows.filter((r) => r.staffId === u.id).map((r) => [isoOf(r.day).slice(8), { s: r.status, in: r.inAt?.toISOString() ?? null, out: r.outAt?.toISOString() ?? null }])),
    })),
  };
}

/** Activity figures for the managed team over a period (IST dates, inclusive). Used by the screens and by submitted reports. */
export async function performance(me: OpPartnerMe, fromISO: string, toISO: string) {
  const ids = await teamIds(me.id);
  const from = istMidnight(fromISO), to = istMidnight(addDays(toISO, 1));
  const [staff, att, calls, demos, fu, assigned, conv] = await Promise.all([
    db.staffUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, empNo: true } }),
    db.hrAttendance.findMany({ where: { staffId: { in: ids }, day: { gte: dateOnly(fromISO), lte: dateOnly(toISO) } }, select: { staffId: true, status: true } }),
    db.callSession.groupBy({ by: ["staffId", "status"], where: { staffId: { in: ids }, launchedAt: { gte: from, lt: to } }, _count: true }),
    db.demoBooking.groupBy({ by: ["staffId"], where: { staffId: { in: ids }, at: { gte: from, lt: to } }, _count: true }),
    db.followUpTask.groupBy({ by: ["staffId", "status"], where: { staffId: { in: ids }, OR: [{ dueAt: { gte: from, lt: to } }, { doneAt: { gte: from, lt: to } }] }, _count: true }),
    db.leadAssignment.groupBy({ by: ["staffId"], where: { staffId: { in: ids }, assignedAt: { gte: from, lt: to } }, _count: true }),
    db.conversionRecord.groupBy({ by: ["staffId"], where: { staffId: { in: ids }, at: { gte: from, lt: to } }, _count: true, _sum: { amountPaise: true } }),
  ]);
  const n = <T extends { staffId: string; _count: number }>(rows: T[], id: string, pick?: (r: T) => boolean) => rows.filter((r) => r.staffId === id && (!pick || pick(r))).reduce((a, r) => a + r._count, 0);
  return staff.sort((a, b) => a.name.localeCompare(b.name)).map((u) => ({
    id: u.id, name: u.name, empNo: u.empNo,
    present: att.filter((a) => a.staffId === u.id && a.status !== "absent").length,
    late: att.filter((a) => a.staffId === u.id && a.status === "late").length,
    absent: att.filter((a) => a.staffId === u.id && a.status === "absent").length,
    calls: n(calls, u.id), callsReported: n(calls, u.id, (r) => r.status === "reported"), demos: n(demos, u.id),
    followUpsDone: n(fu, u.id, (r) => r.status === "done"), followUpsOpen: n(fu, u.id, (r) => r.status === "open"),
    leadsAssigned: n(assigned, u.id), conversions: conv.find((c) => c.staffId === u.id)?._count ?? 0, collectedPaise: conv.find((c) => c.staffId === u.id)?._sum.amountPaise ?? 0,
  }));
}

export const REPORT_KINDS = ["daily", "weekly", "monthly"] as const;
function periodRange(kind: (typeof REPORT_KINDS)[number], period: string) {
  if (kind === "monthly") { if (!MONTH_RE.test(period)) throw new UserError("Choose a month."); return { from: monthStart(period), to: monthEnd(period) }; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(period)) throw new UserError("Choose a date.");
  if (kind === "weekly") { const m = mondayOf(period); return { from: m, to: addDays(m, 6) }; }
  return { from: period, to: period };
}
export const defaultPeriod = (kind: (typeof REPORT_KINDS)[number], today = todayISO()) => (kind === "daily" ? today : kind === "weekly" ? mondayOf(today) : today.slice(0, 7));

export async function reportView(me: OpPartnerMe, kindRaw: string, periodRaw?: string) {
  const kind = z.enum(REPORT_KINDS).parse(kindRaw);
  const period = kind === "weekly" && periodRaw ? mondayOf(periodRaw) : periodRaw || defaultPeriod(kind);
  const { from, to } = periodRange(kind, period);
  const [rows, saved, targets] = await Promise.all([
    performance(me, from, to),
    db.opPartnerReport.findUnique({ where: { partnerId_kind_period: { partnerId: me.id, kind, period } } }),
    kind === "daily" ? [] : db.opPartnerTarget.findMany({ where: { partnerId: me.id, month: from.slice(0, 7) } }),
  ]);
  return { kind, period, from, to, rows, targetPaise: targets.reduce((a, t) => a + t.targetPaise, 0), submitted: saved ? { at: saved.submittedAt.toISOString(), remarks: saved.remarks } : null };
}

export async function submitReport(me: OpPartnerMe, raw: { kind: string; period: string; remarks: string }) {
  const kind = z.enum(REPORT_KINDS).parse(raw.kind);
  const v = await reportView(me, kind, raw.period);
  if (v.from > todayISO()) throw new UserError("You can’t submit a report for a future period.");
  const remarks = z.string().max(2000).parse(raw.remarks ?? "");
  await db.opPartnerReport.upsert({
    where: { partnerId_kind_period: { partnerId: me.id, kind, period: v.period } },
    create: { partnerId: me.id, kind, period: v.period, snapshot: { rows: v.rows, targetPaise: v.targetPaise }, remarks },
    update: { snapshot: { rows: v.rows, targetPaise: v.targetPaise }, remarks, submittedAt: new Date() },
  });
}

export async function reportHistory(me: OpPartnerMe) {
  return (await db.opPartnerReport.findMany({ where: { partnerId: me.id }, orderBy: { submittedAt: "desc" }, take: 60, select: { kind: true, period: true, submittedAt: true } }))
    .map((r) => ({ kind: r.kind, period: r.period, at: r.submittedAt.toISOString() }));
}

export async function targetsView(me: OpPartnerMe, monthRaw?: string) {
  const month = monthRaw && MONTH_RE.test(monthRaw) ? monthRaw : todayISO().slice(0, 7);
  const ids = await teamIds(me.id);
  const [staff, targets, sales] = await Promise.all([
    db.staffUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, empNo: true } }),
    db.opPartnerTarget.findMany({ where: { partnerId: me.id, month } }),
    collected(ids, month),
  ]);
  return {
    month,
    rows: staff.sort((a, b) => a.name.localeCompare(b.name)).map((u) => {
      const t = targets.find((x) => x.staffId === u.id), c = sales.get(u.id) ?? 0;
      return { id: u.id, name: u.name, empNo: u.empNo, targetPaise: t?.targetPaise ?? null, acked: !!t?.ackAt, salesPaise: c - gstIn(c) };
    }),
  };
}
export async function ackTargets(me: OpPartnerMe, month: string) {
  if (!MONTH_RE.test(month)) throw new UserError("Choose a month.");
  await db.opPartnerTarget.updateMany({ where: { partnerId: me.id, month, ackAt: null }, data: { ackAt: new Date() } });
}

// ── Coaching, training, improvement plans and escalations

export const NOTE_KINDS = { training: "Training session", coaching: "Coaching", improvement_plan: "Performance improvement plan", escalation: "Escalation to Medoro" } as const;
const noteIn = z.object({ kind: z.enum(["training", "coaching", "improvement_plan", "escalation"]), staffId: z.string().uuid().optional().or(z.literal("")), title: z.string().trim().min(3, "Give it a short title.").max(120), body: z.string().trim().max(3000).default("") });
export async function addNote(me: OpPartnerMe, raw: z.input<typeof noteIn>) {
  const i = noteIn.parse(raw);
  if (i.staffId && !(await teamIds(me.id)).includes(i.staffId)) throw new UserError("That person isn’t on your team.");
  const n = await db.opPartnerNote.create({ data: { partnerId: me.id, staffId: i.staffId || null, kind: i.kind, title: i.title, body: i.body } });
  if (i.kind === "escalation") await tellAdmins(`${me.orgName} raised an issue: ${i.title}`);
  return n.id;
}
export async function notesView(me: OpPartnerMe) {
  const [rows, staff] = await Promise.all([db.opPartnerNote.findMany({ where: { partnerId: me.id }, orderBy: { createdAt: "desc" }, take: 100 }), db.staffUser.findMany({ where: { id: { in: await teamIds(me.id) } }, select: { id: true, name: true } })]);
  const name = new Map(staff.map((s) => [s.id, s.name]));
  return { team: staff.map((s) => ({ id: s.id, name: s.name })), notes: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, status: r.status, reply: r.reply, repliedAt: r.repliedAt?.toISOString() ?? null, at: r.createdAt.toISOString(), who: r.staffId ? name.get(r.staffId) ?? "" : "" })) };
}

// ── Recruitment: the partner recommends, Medoro decides

const rate = z.coerce.number().int().min(0).max(5);
const candIn = z.object({ name: z.string().trim().min(2, "Enter the candidate’s name.").max(80), phone: z.string().trim().max(20).default(""), email: z.string().trim().max(120).default(""), role: z.string().trim().max(60).default("Sales executive"),
  communication: rate, salesSkill: rate, customerSkill: rate, mockCall: z.string().trim().max(500).default(""), evaluation: z.string().trim().max(1500).default("") });
export async function recommend(me: OpPartnerMe, raw: z.input<typeof candIn>) {
  const i = candIn.parse(raw);
  await db.opPartnerCandidate.create({ data: { partnerId: me.id, ...i } });
  await tellAdmins(`${me.orgName} recommended a candidate: ${i.name}`);
}
export async function candidatesView(me: OpPartnerMe) {
  return (await db.opPartnerCandidate.findMany({ where: { partnerId: me.id }, orderBy: { createdAt: "desc" }, take: 100 })).map((c) => ({
    id: c.id, name: c.name, phone: c.phone, role: c.role, status: c.status, decisionNote: c.decisionNote, at: c.createdAt.toISOString(),
    scores: [c.communication, c.salesSkill, c.customerSkill], mockCall: c.mockCall,
  }));
}

// ── Monthly incentive statements

const stmtView = (s: Awaited<ReturnType<typeof db.opPartnerStatement.findFirstOrThrow>>) => ({
  id: s.id, month: s.month, status: s.status, lines: s.lines as StatementLine[], targetPaise: s.targetPaise, salesPaise: s.salesPaise, eligiblePaise: s.eligiblePaise,
  ratePct: Number(s.ratePct), grossPaise: s.grossPaise, tdsPct: Number(s.tdsPct), tdsPaise: s.tdsPaise, netPaise: s.netPaise, note: s.note,
  issuedAt: s.issuedAt?.toISOString() ?? null, disputeNote: s.disputeNote, reviewedAt: s.reviewedAt?.toISOString() ?? null, approvedAt: s.approvedAt?.toISOString() ?? null, approvedBy: s.approvedBy,
  invoiceNo: s.invoiceNo, invoiceDate: s.invoiceDate ? isoOf(s.invoiceDate) : null, dueDate: s.dueDate ? isoOf(s.dueDate) : null, paidAt: s.paidAt?.toISOString() ?? null, paymentRef: s.paymentRef,
});
export type StatementView = ReturnType<typeof stmtView>;

export async function statementsView(me: OpPartnerMe) {
  return (await db.opPartnerStatement.findMany({ where: { partnerId: me.id, status: { not: "draft" } }, orderBy: { month: "desc" }, take: 24 })).map(stmtView);
}
/** The partner accepts the statement, or raises a discrepancy in writing. */
export async function reviewStatement(me: OpPartnerMe, id: string, accept: boolean, note: string) {
  const s = await db.opPartnerStatement.findFirst({ where: { id, partnerId: me.id } });
  if (!s || s.status !== "issued") throw new UserError("This statement isn’t waiting for your review.");
  const text = z.string().trim().max(1500).parse(note ?? "");
  if (!accept && text.length < 5) throw new UserError("Say what looks wrong, so Medoro can check it.");
  await db.opPartnerStatement.update({ where: { id }, data: accept ? { status: "reviewed", reviewedAt: new Date() } : { status: "disputed", disputeNote: text, disputedAt: new Date() } });
  await tellAdmins(`${me.orgName} ${accept ? "accepted" : "raised a discrepancy on"} the ${s.month} incentive statement`);
}
export async function submitInvoice(me: OpPartnerMe, id: string, raw: { invoiceNo: string; invoiceDate: string }) {
  const s = await db.opPartnerStatement.findFirst({ where: { id, partnerId: me.id } });
  if (!s || s.status !== "approved") throw new UserError("Medoro has to verify the statement before you send an invoice.");
  const no = z.string().trim().min(1, "Enter the invoice number.").max(40).parse(raw.invoiceNo ?? "");
  const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the invoice date.").parse(raw.invoiceDate ?? "");
  if (date > todayISO()) throw new UserError("The invoice date can’t be in the future.");
  const due = payBy(isoOf(s.approvedAt!), date, await holidays());
  await db.opPartnerStatement.update({ where: { id }, data: { status: "invoiced", invoiceNo: no, invoiceDate: dateOnly(date), invoicedAt: new Date(), dueDate: dateOnly(due) } });
  await tellAdmins(`${me.orgName} sent invoice ${no} for ${s.month}`);
}

async function tellAdmins(text: string) {
  const ids = (await db.staffUser.findMany({ where: { role: "super_admin", status: "active" }, select: { id: true } })).map((u) => u.id);
  if (!ids.length) return;
  await db.hrNotification.createMany({ data: ids.map((staffId) => ({ staffId, text: text.slice(0, 240), screen: "" })) });
}

// ── Public application (landing page form)


export const applicationIn = z.object({
  orgName: z.string().trim().min(2, "Enter your organisation name.").max(120),
  repName: z.string().trim().min(2, "Enter the name of the person applying.").max(80),
  designation: z.string().trim().max(60).default(""),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(120),
  phone: z.string().trim().transform((v) => v.replace(/[\s-]/g, "")).pipe(z.string().regex(/^(\+?91)?[6-9]\d{9}$/, "Enter a valid 10-digit mobile number.")),
  city: z.string().trim().max(60).default(""),
  state: z.string().trim().max(60).default(""),
  orgType: z.enum(APPLICANT_TYPES, { message: "Choose the kind of organisation." }),
  teamSize: z.enum(TEAM_SIZES, { message: "Choose the team size you can run." }),
  experience: z.string().trim().max(800).default(""),
  message: z.string().trim().max(1000).default(""),
  website: z.string().max(0).default(""), // honeypot: real people leave it empty
});

/** Saves a public application for Medoro to review. Nothing here opens an account; a super admin does that after approval. */
export async function submitApplication(raw: z.input<typeof applicationIn>, ip: string) {
  const i = applicationIn.parse(raw);
  const { website: _hp, ...data } = i;
  void _hp;
  if (await db.opPartner.findUnique({ where: { email: i.email } })) throw new UserError("This email already belongs to an operating partner. Sign in instead.");
  const open = await db.opPartnerApplication.findFirst({ where: { email: i.email, status: { in: ["new", "contacted"] } } });
  if (open) throw new UserError("We already have your application and will contact you soon.");
  await db.opPartnerApplication.create({ data: { ...data, ip: ip.slice(0, 64) } });
  await tellAdmins(`New operating partner application from ${i.orgName} (${i.repName})`);
  return { ok: true };
}

// ── Medoro side (super admin)

const adminOnly = (s: Staff) => { if (s.role !== "super_admin") throw new UserError("Only the super admin can manage operating partners."); };
export const tempPassword = () => randomBytes(12).toString("base64url");

const partnerIn = z.object({
  orgName: z.string().trim().min(2, "Enter the organisation name.").max(120), repName: z.string().trim().min(2, "Enter the authorised representative.").max(80),
  designation: z.string().trim().max(60).default(""), email: z.string().trim().toLowerCase().email("Enter a valid email."), phone: z.string().trim().max(20).default(""), address: z.string().trim().max(300).default(""),
  agreementRef: z.string().trim().max(60).default(""), agreementDate: z.string().default(""), effectiveDate: z.string().default(""), endDate: z.string().default(""),
  noticeDays: z.coerce.number().int().min(0).max(365).default(30), incentivePct: z.coerce.number().min(0).max(50).default(5), tdsPct: z.coerce.number().min(0).max(30).default(2),
});
const dateOrNull = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? dateOnly(v) : null);

export async function createPartner(s: Staff, raw: z.input<typeof partnerIn>) {
  adminOnly(s);
  const i = partnerIn.parse(raw);
  if (await db.opPartner.findUnique({ where: { email: i.email } })) throw new UserError("A partner with this email already exists.");
  const count = await db.opPartner.count();
  const code = `OP-${String(count + 1).padStart(3, "0")}`;
  const password = tempPassword();
  const p = await db.opPartner.create({ data: { ...i, code, agreementDate: dateOrNull(i.agreementDate), effectiveDate: dateOrNull(i.effectiveDate), endDate: dateOrNull(i.endDate), passwordHash: await hashPassword(password), createdBy: s.name } });
  await syncPartnerStaff(p.id);
  await staffAudit(s, "Operating partner created", `${p.code} ${p.orgName}`);
  return { id: p.id, code: p.code, password };
}
export async function updatePartner(s: Staff, id: string, raw: z.input<typeof partnerIn>) {
  adminOnly(s);
  const i = partnerIn.parse(raw);
  const clash = await db.opPartner.findFirst({ where: { email: i.email, id: { not: id } } });
  if (clash) throw new UserError("Another partner uses this email.");
  await db.opPartner.update({ where: { id }, data: { ...i, agreementDate: dateOrNull(i.agreementDate), effectiveDate: dateOrNull(i.effectiveDate), endDate: dateOrNull(i.endDate) } });
  await syncPartnerStaff(id);
  await staffAudit(s, "Operating partner updated", id);
}
export async function resetPartnerPassword(s: Staff, id: string) {
  adminOnly(s);
  const password = tempPassword();
  await db.$transaction([
    db.opPartner.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true, tokenVersion: { increment: 1 } } }),
  ]);
  await syncPartnerStaff(id);
  await staffAudit(s, "Operating partner password reset", id);
  return { password };
}
export async function setPartnerStatus(s: Staff, id: string, status: string) {
  adminOnly(s);
  const st = z.enum(["active", "suspended", "ended"]).parse(status);
  await db.opPartner.update({ where: { id }, data: { status: st, ...(st !== "active" ? { tokenVersion: { increment: 1 } } : {}) } });
  await syncPartnerStaff(id);
  await staffAudit(s, `Operating partner ${st}`, id);
}

/** Medoro employees who can be given to a partner: active team members who aren't already managed by one. */
export async function assignableEmployees(s: Staff) {
  adminOnly(s);
  const taken = (await db.opPartnerEmployee.findMany({ where: { active: true }, select: { staffId: true } })).map((r) => r.staffId);
  return (await db.staffUser.findMany({ where: { kind: "team", status: "active", deletedAt: null, role: { in: ["sales", "employee"] }, id: { notIn: taken } }, select: { id: true, name: true, empNo: true }, orderBy: { name: "asc" } }));
}
export async function assignEmployee(s: Staff, partnerId: string, staffId: string) {
  adminOnly(s);
  const u = await db.staffUser.findFirst({ where: { id: staffId, kind: "team", status: "active", role: { in: ["sales", "employee"] } } });
  if (!u) throw new UserError("Only an active sales employee can be assigned.");
  const other = await db.opPartnerEmployee.findFirst({ where: { staffId, active: true, partnerId: { not: partnerId } } });
  if (other) throw new UserError("This employee is already managed by another partner. Release them first.");
  await db.opPartnerEmployee.upsert({ where: { partnerId_staffId: { partnerId, staffId } }, create: { partnerId, staffId }, update: { active: true, releasedAt: null, assignedAt: new Date() } });
  await staffAudit(s, "Employee assigned to operating partner", `${u.name} → ${partnerId}`);
}
export async function releaseEmployee(s: Staff, partnerId: string, staffId: string) {
  adminOnly(s);
  await db.opPartnerEmployee.updateMany({ where: { partnerId, staffId, active: true }, data: { active: false, releasedAt: new Date() } });
  await staffAudit(s, "Employee released from operating partner", `${staffId} ← ${partnerId}`);
}
export async function setTarget(s: Staff, partnerId: string, staffId: string, month: string, rupees: number) {
  adminOnly(s);
  if (!MONTH_RE.test(month)) throw new UserError("Choose a month.");
  if (!Number.isFinite(rupees) || rupees < 0) throw new UserError("Enter the target in rupees (before GST).");
  if (!(await teamIds(partnerId)).includes(staffId)) throw new UserError("That employee isn’t on this partner’s team.");
  const targetPaise = Math.round(rupees * 100);
  // A changed target has to be acknowledged again.
  await db.opPartnerTarget.upsert({ where: { partnerId_staffId_month: { partnerId, staffId, month } }, create: { partnerId, staffId, month, targetPaise }, update: { targetPaise, ackAt: null, updatedAt: new Date() } });
}

export async function adminOverview(s: Staff) {
  adminOnly(s);
  const month = todayISO().slice(0, 7);
  const [partners, links, staff, stmts, notes, cands, targets, apps] = await Promise.all([
    db.opPartner.findMany({ orderBy: { createdAt: "asc" } }),
    db.opPartnerEmployee.findMany({ where: { active: true } }),
    db.staffUser.findMany({ where: { kind: "team", role: { in: ["sales", "employee"] } }, select: { id: true, name: true, empNo: true } }),
    db.opPartnerStatement.findMany({ orderBy: { month: "desc" }, take: 200 }),
    db.opPartnerNote.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    db.opPartnerCandidate.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    db.opPartnerTarget.findMany({ where: { month } }),
    db.opPartnerApplication.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
  ]);
  const name = new Map(staff.map((u) => [u.id, u]));
  const org = new Map(partners.map((p) => [p.id, p.orgName]));
  return {
    month,
    applications: apps.map((a) => ({ id: a.id, orgName: a.orgName, repName: a.repName, designation: a.designation, email: a.email, phone: a.phone, city: a.city, state: a.state, orgType: a.orgType, teamSize: a.teamSize, experience: a.experience, message: a.message, status: a.status, note: a.note, decidedBy: a.decidedBy, at: a.createdAt.toISOString(), partnerId: a.partnerId })),
    partners: partners.map((p) => ({
      id: p.id, code: p.code, orgName: p.orgName, repName: p.repName, designation: p.designation, email: p.email, phone: p.phone, address: p.address, agreementRef: p.agreementRef,
      agreementDate: p.agreementDate ? isoOf(p.agreementDate) : "", effectiveDate: p.effectiveDate ? isoOf(p.effectiveDate) : "", endDate: p.endDate ? isoOf(p.endDate) : "",
      noticeDays: p.noticeDays, incentivePct: Number(p.incentivePct), tdsPct: Number(p.tdsPct), status: p.status, lastLoginAt: p.lastLoginAt?.toISOString() ?? null,
      team: links.filter((l) => l.partnerId === p.id).map((l) => ({ id: l.staffId, name: name.get(l.staffId)?.name ?? "?", empNo: name.get(l.staffId)?.empNo ?? "", targetPaise: targets.find((t) => t.partnerId === p.id && t.staffId === l.staffId)?.targetPaise ?? null })),
    })),
    statements: stmts.map((x) => ({ ...stmtView(x), partnerId: x.partnerId, org: org.get(x.partnerId) ?? "", disputeNote: x.disputeNote })),
    notes: notes.map((n) => ({ id: n.id, org: org.get(n.partnerId) ?? "", kind: n.kind, title: n.title, body: n.body, who: n.staffId ? name.get(n.staffId)?.name ?? "" : "", status: n.status, reply: n.reply, at: n.createdAt.toISOString() })),
    candidates: cands.map((c) => ({ id: c.id, org: org.get(c.partnerId) ?? "", name: c.name, phone: c.phone, email: c.email, role: c.role, scores: [c.communication, c.salesSkill, c.customerSkill], mockCall: c.mockCall, evaluation: c.evaluation, status: c.status, decisionNote: c.decisionNote, at: c.createdAt.toISOString() })),
  };
}

const APP_STATUS = ["contacted", "rejected"] as const;
/** Marks an application as contacted or not selected. Approving goes through convertApplication, which creates the account. */
export async function decideApplication(s: Staff, id: string, status: string, note: string) {
  adminOnly(s);
  const st = z.enum(APP_STATUS).parse(status);
  const text = z.string().trim().max(500).parse(note ?? "");
  const a = await db.opPartnerApplication.findUnique({ where: { id } });
  if (!a) throw new UserError("Application not found.");
  if (a.status === "converted") throw new UserError("This applicant already has a partner account.");
  await db.opPartnerApplication.update({ where: { id }, data: { status: st, note: text, decidedBy: s.name, decidedAt: new Date() } });
  await staffAudit(s, `Operating partner application ${st}`, a.orgName);
}

/** Approves an application: creates the partner account from it (the temporary password is returned once). */
export async function convertApplication(s: Staff, id: string) {
  adminOnly(s);
  const a = await db.opPartnerApplication.findUnique({ where: { id } });
  if (!a) throw new UserError("Application not found.");
  if (a.status === "converted") throw new UserError("This applicant already has a partner account.");
  const made = await createPartner(s, { orgName: a.orgName, repName: a.repName, designation: a.designation, email: a.email, phone: a.phone, address: [a.city, a.state].filter(Boolean).join(", ") });
  await db.opPartnerApplication.update({ where: { id }, data: { status: "converted", partnerId: made.id, decidedBy: s.name, decidedAt: new Date() } });
  return made;
}

export async function replyNote(s: Staff, id: string, reply: string, close: boolean) {
  adminOnly(s);
  const text = z.string().trim().min(2, "Write a reply.").max(1500).parse(reply ?? "");
  await db.opPartnerNote.update({ where: { id }, data: { reply: text, repliedBy: s.name, repliedAt: new Date(), status: close ? "closed" : "acknowledged" } });
}

/** Approving a recommended candidate puts them in the HRMS recruitment pipeline; HR still sends the offer. */
export async function decideCandidate(s: Staff, id: string, approve: boolean, note: string) {
  adminOnly(s);
  const c = await db.opPartnerCandidate.findUnique({ where: { id } });
  if (!c || c.status !== "recommended") throw new UserError("This recommendation has already been decided.");
  const text = z.string().trim().max(500).parse(note ?? "");
  let hrCandidateId: string | null = null;
  if (approve) {
    const hr = await db.hrCandidate.create({ data: { name: c.name, email: c.email, phone: c.phone, role: c.role, note: `Recommended by ${(await db.opPartner.findUnique({ where: { id: c.partnerId } }))?.orgName ?? "operating partner"}. ${c.evaluation}`.slice(0, 1500), source: "other", stage: "interview", score: Math.round(((c.communication + c.salesSkill + c.customerSkill) / 15) * 100) } });
    hrCandidateId = hr.id;
  }
  await db.opPartnerCandidate.update({ where: { id }, data: { status: approve ? "approved" : "rejected", decisionNote: text, decidedBy: s.name, decidedAt: new Date(), hrCandidateId } });
  await staffAudit(s, `Operating partner candidate ${approve ? "approved" : "rejected"}`, c.name);
}

// Statements

/** Builds (or rebuilds, while still a draft or disputed) the month's statement from verified conversions. */
export async function prepareStatement(s: Staff, partnerId: string, month: string) {
  adminOnly(s);
  if (!MONTH_RE.test(month)) throw new UserError("Choose a month.");
  if (month >= todayISO().slice(0, 7)) throw new UserError("A statement can only be prepared once the month has ended.");
  const [p, existing] = await Promise.all([db.opPartner.findUniqueOrThrow({ where: { id: partnerId } }), db.opPartnerStatement.findUnique({ where: { partnerId_month: { partnerId, month } } })]);
  if (existing && !["draft", "disputed"].includes(existing.status)) throw new UserError("This statement has already been issued.");
  const ids = await teamIds(partnerId);
  const [staff, sales, targets] = await Promise.all([db.staffUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, empNo: true } }), collected(ids, month), db.opPartnerTarget.findMany({ where: { partnerId, month } })]);
  const prev = new Map(((existing?.lines as StatementLine[] | undefined) ?? []).map((l) => [l.staffId, l]));
  const lines = staff.sort((a, b) => a.name.localeCompare(b.name)).map((u) => lineOf({ staffId: u.id, name: u.name, empNo: u.empNo, targetPaise: targets.find((t) => t.staffId === u.id)?.targetPaise ?? 0, collectedPaise: sales.get(u.id) ?? 0, refundPaise: prev.get(u.id)?.refundPaise ?? 0, note: prev.get(u.id)?.note ?? "" }));
  return saveLines(partnerId, month, lines, Number(p.incentivePct), Number(p.tdsPct), "draft");
}
async function saveLines(partnerId: string, month: string, lines: StatementLine[], ratePct: number, tdsPct: number, status: string) {
  const inc = incentive(lines, ratePct, tdsPct);
  const data = { lines, targetPaise: lines.reduce((a, l) => a + l.targetPaise, 0), salesPaise: lines.reduce((a, l) => a + l.salesPaise, 0), ratePct, tdsPct, status, ...inc };
  const row = await db.opPartnerStatement.upsert({ where: { partnerId_month: { partnerId, month } }, create: { partnerId, month, ...data }, update: data });
  return row.id;
}
/** Medoro enters refunds, chargebacks, unpaid amounts or carried-over adjustments (revenue portion, rupees) for one employee. */
export async function adjustStatement(s: Staff, id: string, staffId: string, refundRupees: number, note: string) {
  adminOnly(s);
  const st = await db.opPartnerStatement.findUniqueOrThrow({ where: { id } });
  if (!["draft", "disputed"].includes(st.status)) throw new UserError("This statement has already been issued.");
  if (!Number.isFinite(refundRupees)) throw new UserError("Enter the adjustment in rupees.");
  const lines = (st.lines as StatementLine[]).map((l) => (l.staffId === staffId ? lineOf({ ...l, refundPaise: Math.round(refundRupees * 100), note: String(note ?? "").slice(0, 200) }) : l));
  await saveLines(st.partnerId, st.month, lines, Number(st.ratePct), Number(st.tdsPct), st.status);
}
export async function issueStatement(s: Staff, id: string) {
  adminOnly(s);
  const st = await db.opPartnerStatement.findUniqueOrThrow({ where: { id } });
  if (!["draft", "disputed"].includes(st.status)) throw new UserError("This statement has already been issued.");
  await db.opPartnerStatement.update({ where: { id }, data: { status: "issued", issuedAt: new Date(), disputeNote: "", disputedAt: null } });
  await staffAudit(s, "Operating partner statement issued", `${st.month} ${st.partnerId}`);
}
/** Medoro verifies the statement against its payment records. */
export async function approveStatement(s: Staff, id: string) {
  adminOnly(s);
  const st = await db.opPartnerStatement.findUniqueOrThrow({ where: { id } });
  if (st.status !== "reviewed" && st.status !== "issued") throw new UserError("The partner hasn’t reviewed this statement yet.");
  await db.opPartnerStatement.update({ where: { id }, data: { status: "approved", approvedAt: new Date(), approvedBy: s.name, ...(st.reviewedAt ? {} : { reviewedAt: new Date() }) } });
  await staffAudit(s, "Operating partner statement verified", `${st.month} ${st.partnerId}`);
}
export async function markStatementPaid(s: Staff, id: string, ref: string) {
  adminOnly(s);
  const st = await db.opPartnerStatement.findUniqueOrThrow({ where: { id } });
  if (st.status !== "invoiced") throw new UserError("Wait for the partner’s invoice first.");
  const r = z.string().trim().min(2, "Enter the payment reference.").max(80).parse(ref ?? "");
  await db.opPartnerStatement.update({ where: { id }, data: { status: "paid", paidAt: new Date(), paymentRef: r } });
  await staffAudit(s, "Operating partner statement paid", `${st.month} ${st.partnerId} ${r}`);
}
