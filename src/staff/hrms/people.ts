import "server-only";
import { checkManager, diff, recordEvent, typeOf } from "./org";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { hashPassword } from "@/server/auth";
import { seal, unseal } from "@/server/vault";
import { UserError } from "@/server/action";
import { mailEnabled, sendMail, type Attachment } from "@/server/mail";
import { welcomeMail } from "./mails";
import { ADMIN_LABEL, hideAdmin } from "./visibility";
import { log } from "@/server/log";
import { addDays, dateOnly, isoOf, todayISO } from "@/lib/dates";
import { staffDomain } from "../auth";
import { IFSC_BANKS, IFSC_RE, MOBILE_RE, PAN_RE, digits } from "../constants";
import { newEmployeeNo, referral } from "../people";
import { stateName } from "./states";
import { audit, inScope, invalidateSettings, loadPerms, loadSettings, need, needAdmin, notify, roleOf, type Me } from "./auth";
import { closeIdle } from "./monitor";
import { kycLabel } from "./kyc";
import { cycleDayOf, firstSalary, payOnWorkingDay } from "./cycles";
import { responsibilityLines } from "./letters";
import { BREAKS, DEFAULT_DEPTS, EMP_TYPES, HR_ROLES, MODULES, ONBOARD_STEPS, type HrRoleId, type Perms, type Settings } from "./constants";

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");
const mobile = z.string().transform(digits).refine((p) => MOBILE_RE.test(p), "Enter a valid 10-digit mobile.");

export type Person = {
  id: string; empNo: string; name: string; email: string; phone: string; status: string; role: HrRoleId; dept: string; designation: string; responsibilities: string; empType: string;
  location: string; managerId: string | null; joinDate: string | null; exitDate: string | null; kyc: "verified" | "submitted" | "missing"; payCycleDay: number; shiftStart: string; taxRegime: "new" | "old"; taxDeclared: number; esiNo: string; ctc: number; incentivePct: number; monthlyTarget: number; personalEmail: string;
  photo: string | null; homeState: string; presence: string; presenceNote: string; mustChangePassword: boolean; profileDone: boolean; docsAccepted: boolean; hasPassword: boolean; onboarding: boolean[];
  /** The operating partner that manages this person ("" for Medoro's own team). */ partnerName: string;
};

/** Presence as others see it: someone "active" who hasn't been seen for 5 minutes is offline. */
const liveStatus = (presence: string, at: Date | null) => (presence !== "offline" && at && Date.now() - at.getTime() < 5 * 60_000 ? presence : "offline");

/** Medoro's own team (not reference partners), with their HR details. */
export async function roster(opts: { includeInactive?: boolean; viewer?: Pick<Me, "role"> & { scope?: string[] } } = {}): Promise<Person[]> {
  const partner = opts.viewer?.role === "partner"; // an operating partner: only their own assigned people, and never pay, tax or KYC details
  const rows = await db.staffUser.findMany({
    where: { kind: "team", role: opts.viewer && hideAdmin(opts.viewer) ? { notIn: ["partner", "super_admin"] } : { not: "partner" }, // nobody but the super admin can see who the super admin is
    deletedAt: null, ...(partner ? { id: { in: opts.viewer?.scope ?? [] } } : {}), ...(opts.includeInactive ? {} : { status: { in: ["active", "invited"] } }) },
    include: { hr: true }, orderBy: { name: "asc" },
  });
  const managed = new Map((await db.opPartnerEmployee.findMany({ where: { active: true, staffId: { in: rows.map((r) => r.id) } }, select: { staffId: true, partner: { select: { orgName: true } } } })).map((m) => [m.staffId, m.partner.orgName]));
  return rows.map((u) => {
    const h = u.hr;
    const p: Person = {
      partnerName: managed.get(u.id) ?? "", id: u.id, empNo: u.empNo, name: u.name, email: u.email, phone: u.phone, status: u.status, role: roleOf(u.role, h?.role), dept: h?.dept ?? "", designation: h?.designation ?? "", responsibilities: h?.responsibilities ?? "",
      empType: h?.empType ?? "Full-time", location: h?.location ?? "", homeState: h?.homeState ?? "", managerId: h?.managerId ?? null, joinDate: h?.joinDate ? isoOf(h.joinDate) : null, exitDate: h?.exitDate ? isoOf(h.exitDate) : null, kyc: kycLabel(h), payCycleDay: h?.payCycleDay ?? 0, shiftStart: h?.shiftStart ?? "", taxRegime: h?.taxRegime === "old" ? "old" : "new", taxDeclared: h?.taxDeclared ?? 0, esiNo: h?.esiNo ?? "", ctc: h?.ctc ?? 0,
      incentivePct: Number(h?.incentivePct ?? 0), monthlyTarget: h?.monthlyTarget ?? 40, personalEmail: h?.personalEmail ?? "", photo: h?.photo ?? null,
      presence: liveStatus(h?.presence ?? "offline", h?.presenceAt ?? null), presenceNote: h?.presenceNote ?? "", mustChangePassword: h?.mustChangePassword ?? false,
      profileDone: h?.profileDone ?? false, docsAccepted: !!h?.docsAcceptedAt, hasPassword: !!u.passwordHash,
      onboarding: ONBOARD_STEPS.map((_, i) => Array.isArray(h?.onboarding) && h.onboarding[i] === true),
    };
    return partner ? { ...p, kyc: "missing", payCycleDay: 0, taxRegime: "new", taxDeclared: 0, esiNo: "", ctc: 0, incentivePct: 0, personalEmail: "", hasPassword: false } : p;
  });
}
/** Names by id. For anyone but the super admin, the super admin reads "Admin". */
export const nameMap = async (viewer?: Partial<Pick<Me, "role">>) => new Map((await db.staffUser.findMany({ where: { kind: "team" }, select: { id: true, name: true, role: true } })).map((u) => [u.id, viewer && hideAdmin(viewer) && u.role === "super_admin" ? ADMIN_LABEL : u.name]));

// ── Departments
export async function departments() {
  let rows = await db.hrDepartment.findMany({ orderBy: { name: "asc" } });
  if (!rows.length) {
    await db.hrDepartment.createMany({ data: DEFAULT_DEPTS.map((name) => ({ name })), skipDuplicates: true });
    rows = await db.hrDepartment.findMany({ orderBy: { name: "asc" } });
  }
  return rows.map((d) => ({ id: d.id, name: d.name, headId: d.headId }));
}
export async function saveDepartment(me: Me, raw: { id?: string; name: string; headId?: string | null }) {
  need(me, "employees");
  const i = z.object({ id: z.string().optional(), name: z.string().trim().min(2, "Enter the department name.").max(60), headId: z.string().nullish() }).parse(raw);
  const clash = await db.hrDepartment.findFirst({ where: { name: { equals: i.name, mode: "insensitive" }, ...(i.id ? { id: { not: i.id } } : {}) } });
  if (clash) throw new UserError("A department with this name already exists.");
  if (i.id) {
    const old = await db.hrDepartment.findUnique({ where: { id: i.id } });
    if (!old) throw new UserError("Department not found.");
    await db.$transaction([
      db.hrDepartment.update({ where: { id: i.id }, data: { name: i.name, headId: i.headId || null } }),
      db.hrProfile.updateMany({ where: { dept: old.name }, data: { dept: i.name } }),
    ]);
  } else await db.hrDepartment.create({ data: { name: i.name, headId: i.headId || null } });
  await audit(me, i.id ? "Department updated" : "Department created", i.name);
}
export async function deleteDepartment(me: Me, id: string) {
  need(me, "employees");
  const d = await db.hrDepartment.findUnique({ where: { id } });
  if (!d) throw new UserError("Department not found.");
  const n = await db.hrProfile.count({ where: { dept: d.name, staff: { status: { in: ["active", "invited"] } } } });
  if (n) throw new UserError(`${n} employee${n > 1 ? "s are" : " is"} still in ${d.name}. Move them first.`);
  await db.hrDepartment.delete({ where: { id } });
  await audit(me, "Department deleted", d.name);
}

// ── New employee: official email, employee ID and a temporary password are generated.
/** The company domain every official email uses (never the HR user's own address). */
export const officialDomain = () => (staffDomain() === "*" ? "medoro.in" : staffDomain());
const domain = officialDomain;
const slug = (name: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z\s]/g, "").trim().split(/\s+/).filter(Boolean);
const taken = async (email: string) => !!(await db.staffUser.findFirst({ where: { email }, select: { id: true } }));
/** firstname.lastname@domain, with a number added when it is taken. */
export async function officialEmail(name: string) {
  const parts = slug(name);
  if (!parts.length) return "";
  const base = parts.length > 1 ? `${parts[0]}.${parts[parts.length - 1]}` : parts[0];
  return firstFree(base);
}
async function firstFree(base: string) {
  for (let n = 0; n < 50; n++) {
    const email = `${base}${n ? n + 1 : ""}@${domain()}`;
    if (!(await taken(email))) return email;
  }
  throw new UserError("Couldn’t make an official email for this name. Try a different spelling.");
}
/** Username rules, like a social handle: lowercase letters, digits and dots; starts with a letter; no double or trailing dot. */
export function usernameProblem(user: string) {
  if (user.length < 3) return "Use at least 3 characters.";
  if (user.length > 40) return "Use 40 characters or fewer.";
  if (!/^[a-z][a-z0-9.]*$/.test(user)) return "Use only lowercase letters, numbers and dots, starting with a letter.";
  if (user.includes("..") || user.endsWith(".")) return "Dots can’t be doubled or at the end.";
  return "";
}
/** Live check for the New Employee form: is this username free? Suggests the next free one when it isn’t. */
export async function checkOfficialUsername(raw: string) {
  const user = raw.trim().toLowerCase();
  const email = `${user}@${domain()}`;
  const problem = usernameProblem(user);
  if (problem) return { email, available: false, reason: problem, suggestion: "" };
  if (!(await taken(email))) return { email, available: true, reason: "", suggestion: "" };
  return { email, available: false, reason: `${email} is already taken.`, suggestion: await firstFree(user) };
}
const pick = (s: string) => s[randomInt(0, s.length)];
/** 14 characters with upper, lower, digit and symbol; no look-alike characters. */
export function tempPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "#@%&"];
  const all = sets.join("");
  const chars = [...sets.map(pick), ...Array.from({ length: 10 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(0, i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

/** Rupee amount typed by a person: "1,20,000", "₹120000" or "120000 CTC" all mean 120000. */
const rupees = z.preprocess((v) => (typeof v === "string" ? Number(v.replace(/[^\d.]/g, "") || "x") : v), z.number({ error: "Enter the annual CTC as a number, e.g. 120000." }).int("Enter the annual CTC in rupees.").min(0).max(100_000_000));
export const newEmployeeSchema = z.object({
  name: z.string().trim().min(3, "Enter the full name.").max(80),
  personalEmail: z.string().trim().toLowerCase().regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Enter a valid personal email."),
  phone: mobile, dept: z.string().trim().min(1, "Choose a department.").max(60), designation: z.string().trim().min(2, "Enter the designation.").max(80),
  role: z.enum(["employee", "hr", "finance", "sales"]), empType: z.enum(EMP_TYPES), joinDate: iso,
  ctc: rupees, location: z.string().trim().max(60).default(""),
  managerId: z.string().nullish(), incentivePct: z.coerce.number().min(0).max(5, "Sales incentive can’t be more than 5%.").default(0),
  homeState: z.string().trim().default("").refine((v) => !v || !!stateName(v), "Choose the state from the list.").transform(stateName),
  /** Optional username for the official email (the part before @). Generated from the name when blank. */
  emailUser: z.string().trim().toLowerCase().default(""),
});

export async function createEmployee(me: Me, raw: z.input<typeof newEmployeeSchema>) {
  need(me, "employees");
  const i = newEmployeeSchema.parse(raw);
  if ((i.role === "hr" || i.role === "finance") && me.role !== "admin") throw new UserError("Only the super admin can give HR or Finance access.");
  return insertEmployee(me, i);
}

/**
 * Creates the employee record and account, and emails the welcome (ID, official email, temporary password) to the personal email.
 * `by` is who it is recorded against: HR creating the profile, or the HR person who sent an offer the candidate has now e-signed.
 */
export async function insertEmployee(by: { id: string | null; name: string }, i: z.output<typeof newEmployeeSchema>, opts: { attachments?: Attachment[]; note?: string } = {}) {
  const me = by;
  if (await db.staffUser.findFirst({ where: { kind: "team", phone: i.phone, status: { not: "deactivated" } } })) throw new UserError("An employee with this mobile number already exists.");
  if (await db.hrProfile.findFirst({ where: { personalEmail: i.personalEmail, staff: { status: { not: "deactivated" } } } })) throw new UserError("An employee with this personal email already exists.");
  let email: string;
  if (i.emailUser) {
    const c = await checkOfficialUsername(i.emailUser);
    if (!c.available) throw new UserError(c.suggestion ? `${c.reason} Try ${c.suggestion.split("@")[0]}.` : c.reason);
    email = c.email;
  } else email = await officialEmail(i.name);
  if (!email) throw new UserError("Enter a username for the official email.");
  const managerId = await checkManager(null, i.managerId);
  const { empNo, n } = await newEmployeeNo();
  const temp = tempPassword();
  const staffRole = i.role === "sales" ? "sales" : "employee";
  const u = await db.staffUser.create({
    data: {
      empNo, name: i.name, email, kind: "team", phone: i.phone, team: i.dept, role: staffRole, status: "active", passwordHash: await hashPassword(temp), approvedBy: me.name,
      referralCode: staffRole === "sales" ? referral(i.name, n) : null,
      hr: { create: { payCycleDay: cycleDayOf(i.joinDate), role: i.role, dept: i.dept, designation: i.designation, empType: i.empType, location: i.location, homeState: i.homeState, managerId, joinDate: dateOnly(i.joinDate), ctc: i.ctc, incentivePct: i.role === "sales" ? i.incentivePct : 0, personalEmail: i.personalEmail, mustChangePassword: true } },
    },
  });
  await recordEvent({ staffId: u.id, type: "joined", effective: i.joinDate, byId: me.id, changes: { dept: [null, i.dept], designation: [null, i.designation], role: [null, i.role], managerId: [null, managerId], ctc: [null, i.ctc] } });
  await audit(me, "Employee created", `${empNo} · ${email} · ${i.role}`);
  let mailed = false;
  if (mailEnabled()) {
    mailed = await sendMail({ to: i.personalEmail, ...welcomeMail({ name: i.name, empNo, email, temp, org: (await loadSettings()).company.name || "Medoro", note: opts.note }), ...(opts.attachments?.length ? { attachments: opts.attachments } : {}) })
      .then(() => true).catch((e) => { log.error("welcome mail failed", { err: e }); return false; });
  }
  const due = firstSalary(i.joinDate).payDate, set = await loadSettings();
  const hol = new Set((await db.hrHoliday.findMany({ where: { day: { gte: dateOnly(addDays(due, -14)), lte: dateOnly(due) } } })).map((h) => isoOf(h.day)));
  const off = (d: string) => set.weekOff.includes(dateOnly(d).getUTCDay()) || hol.has(d);
  return { id: u.id, empNo, email, temp, mailed, firstSalary: payOnWorkingDay(due, off) };
}

export const editEmployeeSchema = newEmployeeSchema.omit({ personalEmail: true, phone: true, joinDate: true, name: true }).extend({
  joinDate: iso.nullish(), payCycleDay: z.coerce.number().int().min(0, "Pick the day of the month the pay cycle starts, or 0 for the calendar month.").max(31).optional(), shiftStart: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/, "Enter the shift start as HH:MM.").default(""),
  taxRegime: z.enum(["new", "old"]).default("new"), taxDeclared: z.coerce.number().int().min(0, "Deductions can’t be negative.").max(5_000_000).default(0),
  esiNo: z.string().trim().regex(/^$|^\d{10}$|^\d{17}$/, "The ESI number is 10 or 17 digits.").default(""), monthlyTarget: z.coerce.number().int().min(0).max(1000).default(40),
  /** Key responsibilities of the role, one per line. Left out = unchanged. */
  responsibilities: z.string().max(3000, "Keep the responsibilities under 3,000 characters.").optional(),
  /** Name and contact details. Left out = unchanged. */
  name: newEmployeeSchema.shape.name.optional(), phone: mobile.optional(), personalEmail: newEmployeeSchema.shape.personalEmail.optional(),
});
export async function updateEmployee(me: Me, id: string, raw: z.input<typeof editEmployeeSchema>) {
  need(me, "employees");
  // Pay, tax, role and reporting line are someone else's decision: HR can't edit their own employment record.
  if (id === me.id && me.role !== "admin") throw new UserError("Someone else has to edit your own employment record. Ask another HR admin or the super admin.");
  const i = editEmployeeSchema.parse(raw);
  const u = await db.staffUser.findUnique({ where: { id }, include: { hr: true } });
  if (!u || u.kind !== "team") throw new UserError("Employee not found.");
  if (i.payCycleDay !== undefined && i.payCycleDay !== (u.hr?.payCycleDay ?? 0) && (await db.hrPayslip.count({ where: { staffId: id } }))) throw new UserError("This person has been paid already, so their pay cycle can’t change.");
  const was = roleOf(u.role, u.hr?.role);
  if (was === "admin" && me.role !== "admin") throw new UserError("Only the super admin can edit a super admin.");
  if (i.role !== was && was !== "admin" && me.role !== "admin") throw new UserError("Only the super admin can change system access.");
  const role = was === "admin" ? "admin" : i.role;
  if (u.hr && u.hr.ctc !== i.ctc && me.role !== "admin" && (await loadSettings(true)).ctcNeedsApproval) throw new UserError("Salary changes need approval: raise a salary change under Approvals.");
  const managerId = await checkManager(id, i.managerId);
  if (i.phone && i.phone !== u.phone && (await db.staffUser.findFirst({ where: { kind: "team", phone: i.phone, id: { not: id }, status: { not: "deactivated" } } }))) throw new UserError("An employee with this mobile number already exists.");
  if (i.personalEmail && i.personalEmail !== u.hr?.personalEmail && (await db.hrProfile.findFirst({ where: { personalEmail: i.personalEmail, staffId: { not: id }, staff: { status: { not: "deactivated" } } } }))) throw new UserError("An employee with this personal email already exists.");
  // The staff console role follows sales access; console-only roles (customer care, super admin) are left alone.
  const staffRole = u.role === "super_admin" || u.role === "care" ? u.role : role === "sales" ? "sales" : "employee";
  const data = { role, dept: i.dept, designation: i.designation, empType: i.empType, location: i.location, homeState: i.homeState, managerId, joinDate: i.joinDate ? dateOnly(i.joinDate) : null, ctc: i.ctc, incentivePct: role === "sales" ? i.incentivePct : 0, monthlyTarget: i.monthlyTarget, ...(i.payCycleDay !== undefined ? { payCycleDay: i.payCycleDay } : {}), shiftStart: i.shiftStart, taxRegime: i.taxRegime, taxDeclared: i.taxRegime === "old" ? i.taxDeclared : 0, esiNo: i.esiNo, ...(i.personalEmail ? { personalEmail: i.personalEmail } : {}), ...(i.responsibilities !== undefined ? { responsibilities: responsibilityLines(i.responsibilities).join("\n") } : {}) } as const;
  // The history keeps the employment terms that changed (not tax or contact details).
  const tracked = (h: Record<string, unknown>) => ({ role: h.role, dept: h.dept, designation: h.designation, empType: h.empType, location: h.location, managerId: h.managerId ?? null, ctc: h.ctc, incentivePct: Number(h.incentivePct ?? 0), shiftStart: h.shiftStart });
  const changes = u.hr ? diff(tracked(u.hr as unknown as Record<string, unknown>), tracked(data)) : {};
  await db.$transaction(async (tx) => {
    await tx.hrProfile.upsert({ where: { staffId: id }, update: data, create: { staffId: id, ...data } });
    await tx.staffUser.update({ where: { id }, data: { role: staffRole, team: i.dept, ...(i.name ? { name: i.name } : {}), ...(i.phone ? { phone: i.phone } : {}) } });
    if (u.hr && u.hr.ctc !== i.ctc) await tx.hrSalaryRevision.create({ data: { staffId: id, fromCtc: u.hr.ctc, toCtc: i.ctc, byId: me.id } });
    if (Object.keys(changes).length) await recordEvent({ staffId: id, type: typeOf(changes), changes, byId: me.id }, tx);
  });
  await audit(me, "Employee updated", `${u.empNo} · ${role} · ${i.dept} · ${i.designation}${i.name && i.name !== u.name ? ` · renamed from ${u.name} to ${i.name}` : ""}`);
}

/** Changes of annual CTC, newest first (HR). */
export async function salaryRevisions() {
  const rows = await db.hrSalaryRevision.findMany({ orderBy: { at: "desc" }, take: 1000 });
  return rows.map((r) => ({ id: r.id, staffId: r.staffId, from: r.fromCtc, to: r.toCtc, on: todayISO(r.at) }));
}

/** Deactivating records the last working day (today unless given): payroll pays up to it, in that month. */
export async function setEmployeeActive(me: Me, id: string, active: boolean, lastDay?: string) {
  need(me, "employees");
  if (id === me.id) throw new UserError("You can’t change your own access.");
  const u = await db.staffUser.findUnique({ where: { id } });
  if (!u || u.kind !== "team" || u.deletedAt) throw new UserError("Employee not found.");
  if (u.role === "super_admin" && me.role !== "admin") throw new UserError("Only the super admin can change a super admin.");
  if (!active && u.role === "super_admin" && (await db.staffUser.count({ where: { role: "super_admin", status: "active" } })) <= 1) throw new UserError("Keep at least one active super admin.");
  const hr = await db.hrProfile.findUnique({ where: { staffId: id }, select: { joinDate: true } });
  const exit = active ? null : iso.parse(lastDay || todayISO());
  if (exit && exit > addDays(todayISO(), 180)) throw new UserError("The last working day can be at most 180 days ahead.");
  // A last working day still to come (a notice period): the person keeps working and is deactivated the day after it.
  const later = !!exit && exit > todayISO();
  if (exit && hr?.joinDate && exit < isoOf(hr.joinDate)) throw new UserError("The last working day can’t be before the joining date.");
  await db.$transaction([
    db.staffUser.update({ where: { id }, data: { status: active || later ? "active" : "deactivated", tokenVersion: active || later ? undefined : { increment: 1 } } }),
    ...(hr ? [db.hrProfile.update({ where: { staffId: id }, data: { exitDate: exit ? dateOnly(exit) : null } })] : []),
    // Cancelling an exit (or reactivating) closes the resignation or recorded exit it belonged to (HRMS → Exits).
    ...(active ? [db.hrExit.updateMany({ where: { staffId: id, status: { in: ["accepted", "recorded"] } }, data: { status: "cancelled" } })] : []),
  ]);
  await recordEvent({ staffId: id, type: active ? "reactivated" : "exit", effective: active ? todayISO() : exit!, byId: me.id, note: active ? (u.status === "active" ? "Exit cancelled" : "Reactivated") : later ? "Last working day recorded (notice period)" : "Deactivated" });
  if (later) await notify([id], `Your last working day is recorded as ${exit}.`, "profile");
  await audit(me, active ? (u.status === "active" ? "Exit cancelled" : "Employee reactivated") : later ? "Exit recorded" : "Employee deactivated", `${u.empNo} · ${u.email}${exit ? ` · last working day ${exit}` : ""}`);
}

/**
 * Deletes an employee's account: they vanish from the directory, every sign-in route is closed and their
 * official email can be given to someone new. Payslips, PF/ESI and other records stay, as the law requires them kept.
 * Someone still working is deactivated first, with today as their last working day (or none if they hadn't joined yet).
 */
export async function deleteEmployee(me: Me, id: string) {
  need(me, "employees");
  if (id === me.id) throw new UserError("You can’t delete your own account.");
  const u = await db.staffUser.findUnique({ where: { id } });
  if (!u || u.kind !== "team" || u.deletedAt) throw new UserError("Employee not found.");
  if (u.role === "super_admin" && me.role !== "admin") throw new UserError("Only the super admin can delete a super admin.");
  const leaving = u.status !== "deactivated";
  if (leaving && u.role === "super_admin" && (await db.staffUser.count({ where: { role: "super_admin", status: "active", deletedAt: null } })) <= 1) throw new UserError("Keep at least one active super admin.");
  const hr = leaving ? await db.hrProfile.findUnique({ where: { staffId: id }, select: { joinDate: true, exitDate: true } }) : null;
  const today = todayISO();
  // Their last working day becomes today, unless they had already set one in the past or hadn't joined yet.
  const exit = !hr ? undefined : hr.joinDate && isoOf(hr.joinDate) > today ? null : hr.exitDate && isoOf(hr.exitDate) <= today ? undefined : dateOnly(today);
  await db.$transaction([
    db.staffUser.update({ where: { id }, data: {
      deletedAt: new Date(), status: "deactivated", email: `deleted-${u.id.slice(0, 8)}.${u.email}`, passwordHash: null, totpSecret: null, totpEnabled: false, googleSub: null,
      inviteTokenHash: null, inviteExpiresAt: null, tokenVersion: { increment: 1 },
    } }),
    db.staffSession.updateMany({ where: { staffId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    db.hrProfile.updateMany({ where: { staffId: id }, data: { otpHash: null, otpExpiresAt: null, ...(exit !== undefined ? { exitDate: exit } : {}) } }),
  ]);
  await audit(me, "Employee account deleted", `${u.empNo} · ${u.name} · ${u.email}${leaving ? " · was active, deactivated today" : ""}`);
}

/** A password HR reads out to someone who forgot theirs. Works for one sign-in within 24 hours; then they set a new one. */
export async function issueOneTimePassword(me: Me, id: string) {
  need(me, "employees");
  const u = await db.staffUser.findUnique({ where: { id }, include: { hr: true } });
  if (!u || u.kind !== "team" || u.status === "deactivated") throw new UserError("Employee not found or deactivated.");
  if (u.role === "super_admin" && me.role !== "admin") throw new UserError("Only the super admin can reset a super admin.");
  const otp = tempPassword();
  const data = { otpHash: await hashPassword(otp), otpExpiresAt: new Date(Date.now() + 24 * 3600_000) };
  await db.hrProfile.upsert({ where: { staffId: id }, update: data, create: { staffId: id, role: roleOf(u.role, undefined), ...data } });
  await audit(me, "One-time password issued", `${u.empNo} · ${u.email}`);
  return { otp, name: u.name, empNo: u.empNo };
}

export async function tickOnboarding(me: Me, id: string, step: number, done: boolean) {
  need(me, "employees");
  if (me.role === "partner") inScope(me, id); // only their own people's onboarding
  const p = await db.hrProfile.findUnique({ where: { staffId: id } });
  if (!p) throw new UserError("Employee not found.");
  const ticks = ONBOARD_STEPS.map((_, i) => Array.isArray(p.onboarding) && p.onboarding[i] === true);
  if (!Number.isInteger(step) || step < 0 || step >= ticks.length) throw new UserError("Unknown step.");
  await db.hrProfile.update({ where: { staffId: id }, data: { onboarding: ticks.map((t, i) => (i === step ? done : t)) } });
}

// ── My profile: personal, emergency and bank details. Account number and PAN are sealed; screens show them masked.
export async function myProfile(me: Me) {
  const u = await db.staffUser.findUniqueOrThrow({ where: { id: me.id }, include: { hr: true } });
  const h = u.hr!;
  const mgr = h.managerId ? await db.staffUser.findUnique({ where: { id: h.managerId }, select: { name: true } }) : null;
  return {
    empNo: u.empNo, name: u.name, email: u.email, phone: u.phone, role: me.role, dept: h.dept, designation: h.designation, responsibilities: h.responsibilities, empType: h.empType, location: h.location, manager: mgr?.name ?? "",
    joinDate: h.joinDate ? isoOf(h.joinDate) : "", ctc: h.ctc, incentivePct: Number(h.incentivePct), personalEmail: h.personalEmail, dob: h.dob ? isoOf(h.dob) : "", gender: h.gender, address: h.address,
    emergencyName: h.emergencyName, emergencyPhone: h.emergencyPhone, bloodGroup: h.bloodGroup, bankHolder: h.bankHolder, bankLast4: h.bankLast4, bankIfsc: h.bankIfsc, bankName: h.bankName,
    panMasked: h.panMasked, uan: h.uan, photo: h.photo, profileDone: h.profileDone, docsAccepted: !!h.docsAcceptedAt, docsAcceptedAt: h.docsAcceptedAt?.toISOString() ?? null, totp: u.totpEnabled,
  };
}

export const profileSchema = z.object({
  phone: mobile, personalEmail: z.string().trim().toLowerCase().regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/, "Enter a valid personal email.").or(z.literal("")),
  dob: iso.or(z.literal("")), gender: z.string().trim().max(20).default(""), address: z.string().trim().max(300).default(""),
  emergencyName: z.string().trim().max(80).default(""), emergencyPhone: z.string().transform(digits).refine((p) => !p || MOBILE_RE.test(p), "Enter a valid emergency mobile."),
  bloodGroup: z.string().trim().max(5).default(""),
  bankHolder: z.string().trim().max(80).default(""), bankAccount: z.string().trim().regex(/^\d{9,18}$/, "Account number is 9 to 18 digits.").or(z.literal("")),
  bankIfsc: z.string().trim().toUpperCase().regex(IFSC_RE, "IFSC looks wrong (e.g. HDFC0001234).").or(z.literal("")),
  pan: z.string().trim().toUpperCase().regex(PAN_RE, "PAN looks wrong (e.g. ABCDE1234F).").or(z.literal("")),
  uan: z.string().trim().regex(/^\d{12}$/, "UAN is 12 digits.").or(z.literal("")),
});
/** Blank bank account or PAN keeps what is saved. `complete` is the first sign-in step, where the essentials are required. */
export async function saveProfile(me: Me, raw: z.input<typeof profileSchema>, complete = false) {
  const i = profileSchema.parse(raw);
  const h = await db.hrProfile.findUniqueOrThrow({ where: { staffId: me.id } });
  if (i.dob && i.dob > todayISO()) throw new UserError("Date of birth can’t be in the future.");
  if (complete) {
    if (!i.dob || !i.address || !i.emergencyName || !i.emergencyPhone) throw new UserError("Fill in date of birth, address and an emergency contact.");
    if (!(i.bankAccount || h.bankLast4) || !(i.bankIfsc || h.bankIfsc) || !i.bankHolder) throw new UserError("Add the bank account your salary goes to.");
    if (!(i.pan || h.panMasked)) throw new UserError("Enter your PAN. It is needed for salary tax.");
  }
  await db.$transaction([
    db.staffUser.update({ where: { id: me.id }, data: { phone: i.phone } }),
    db.hrProfile.update({
      where: { staffId: me.id },
      data: {
        personalEmail: i.personalEmail || h.personalEmail, dob: i.dob ? dateOnly(i.dob) : null, gender: i.gender, address: i.address, emergencyName: i.emergencyName, emergencyPhone: i.emergencyPhone,
        bloodGroup: i.bloodGroup, bankHolder: i.bankHolder, uan: i.uan,
        // A different holder name, account or IFSC is a different account: HR's earlier confirmation no longer applies.
        ...((i.bankHolder !== h.bankHolder || (i.bankAccount && i.bankAccount.slice(-4) !== h.bankLast4) || (i.bankIfsc && i.bankIfsc !== h.bankIfsc)) ? { bankConfirmedAt: null } : {}),
        ...(i.bankAccount ? { bankAccountSealed: new Uint8Array(seal(i.bankAccount)), bankLast4: i.bankAccount.slice(-4) } : {}),
        ...(i.bankIfsc ? { bankIfsc: i.bankIfsc, bankName: IFSC_BANKS[i.bankIfsc.slice(0, 4)] ?? i.bankIfsc.slice(0, 4) } : {}),
        ...(i.pan ? { panSealed: new Uint8Array(seal(i.pan)), panMasked: i.pan.slice(0, 2) + "•••••" + i.pan.slice(-3) } : {}),
        ...(complete ? { profileDone: true } : {}),
      },
    }),
  ]);
  await audit(me, complete ? "Profile completed" : "Profile updated");
}
/** HR confirms the saved bank account is the employee's own when the holder's name differs from theirs (a joint account, a spelling). */
export async function confirmBank(me: Me, staffId: string) {
  need(me, "payroll");
  if (staffId === me.id && me.role !== "admin") throw new UserError("Someone else has to confirm your own bank account.");
  const u = await db.staffUser.findUnique({ where: { id: staffId }, select: { name: true, empNo: true, hr: { select: { bankLast4: true, bankHolder: true } } } });
  if (!u?.hr?.bankLast4) throw new UserError("This person has no bank account saved.");
  await db.hrProfile.update({ where: { staffId }, data: { bankConfirmedAt: new Date() } });
  await audit(me, "Bank account confirmed as the employee’s own", `${u.empNo} · holder ${u.hr.bankHolder} · ••••${u.hr.bankLast4}`);
}
export const openBankAccount = (sealed: Uint8Array | null) => (sealed ? unseal(sealed).toString() : "");

export async function savePhoto(me: Me, dataUrl: string | null) {
  if (dataUrl !== null && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > 200_000)) throw new UserError("Choose a JPG or PNG photo. It is resized to a small square before saving.");
  await db.hrProfile.update({ where: { staffId: me.id }, data: { photo: dataUrl } });
}

export async function acceptDocuments(me: Me) {
  // The appointment letter and the NDA are e-signed first; accepting then records the offer letter and completes the step.
  const signed = await db.hrLetterSign.findMany({ where: { staffId: me.id, type: { in: ["appointment", "nda"] } }, select: { type: true } });
  if (signed.length < 2) throw new UserError("Sign your appointment letter and non-disclosure agreement first.");
  await db.hrProfile.update({ where: { staffId: me.id }, data: { docsAcceptedAt: new Date() } });
  await audit(me, "Joining documents accepted", "Offer letter acknowledged; appointment letter and non-disclosure agreement signed electronically");
}

// ── Presence and breaks
export async function startBreak(me: Me, kind: string) {
  const k = z.enum(BREAKS).parse(kind);
  await closeIdle(me.id); // a break isn't idle time
  await db.$transaction([
    db.hrBreak.updateMany({ where: { staffId: me.id, endAt: null }, data: { endAt: new Date() } }),
    db.hrBreak.create({ data: { staffId: me.id, kind: k } }),
    db.hrProfile.update({ where: { staffId: me.id }, data: { presence: "break", presenceNote: k, presenceAt: new Date() } }),
  ]);
}
export async function endBreak(me: Me) {
  const open = await db.hrBreak.findMany({ where: { staffId: me.id, endAt: null } });
  const now = new Date();
  // The daily lunch hour is taken off automatically, so a "Lunch" break isn't counted a second time.
  const mins = open.filter((b) => b.kind !== "Lunch").reduce((a, b) => a + Math.max(0, Math.round((now.getTime() - b.startAt.getTime()) / 60_000)), 0);
  await db.$transaction([
    db.hrBreak.updateMany({ where: { staffId: me.id, endAt: null }, data: { endAt: now } }),
    db.hrProfile.update({ where: { staffId: me.id }, data: { presence: "active", presenceNote: "", presenceAt: now } }),
    db.hrAttendance.updateMany({ where: { staffId: me.id, day: dateOnly(todayISO()) }, data: { breakMin: { increment: mins } } }),
  ]);
}
export async function signedOut(me: Me) {
  await db.hrBreak.updateMany({ where: { staffId: me.id, endAt: null }, data: { endAt: new Date() } });
  await db.hrProfile.update({ where: { staffId: me.id }, data: { presence: "offline", presenceNote: "" } }).catch(() => {});
}

// ── Notifications
export async function notifications(me: Me) {
  const rows = await db.hrNotification.findMany({ where: { staffId: me.id }, orderBy: { createdAt: "desc" }, take: 20 });
  return rows.map((n) => ({ id: n.id, text: n.text, screen: n.screen, unread: !n.readAt, at: n.createdAt.toISOString() }));
}
export async function readNotifications(me: Me) {
  await db.hrNotification.updateMany({ where: { staffId: me.id, readAt: null }, data: { readAt: new Date() } });
}

// ── Super admin: settings, permissions, audit log
export const settingsSchema = z.object({
  company: z.object({
    name: z.string().trim().min(2, "Enter the company name.").max(120), address: z.string().trim().max(300), gstin: z.string().trim().toUpperCase().regex(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, "GSTIN looks wrong."),
    state: z.string().trim().max(40), phone: z.string().trim().max(20), email: z.string().trim().max(120), bank: z.string().trim().max(200),
  }),
  checkin: z.boolean(), selfie: z.boolean(), kycBlock: z.boolean().default(false), idleMonitor: z.boolean(), idleMinutes: z.coerce.number().int().min(1, "Idle time is at least 1 minute.").max(30, "Idle time is at most 30 minutes."), workHours: z.coerce.number().min(1, "Work at least 1 hour a day.").max(12, "Work hours can be at most 12 a day."), lunchFrom: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter the lunch start as HH:MM."), lunchTo: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter the lunch end as HH:MM."), lateAfter: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter the time as HH:MM."),
  weekOff: z.array(z.coerce.number().int().min(0).max(6)).max(6, "Keep at least one working day in the week.").default([0, 6]),
  leave: z.object({ casual: z.coerce.number().int().min(0).max(60), sick: z.coerce.number().int().min(0).max(60), privilege: z.coerce.number().int().min(0).max(60), comp: z.coerce.number().int().min(0).max(60) }),
  carryForward: z.coerce.number().int().min(0).max(120).default(30),
  ptax: z.coerce.number().int().min(0).max(2500), payDay: z.coerce.number().int().min(1).max(28),
  mfaPrivileged: z.boolean().default(false), ctcNeedsApproval: z.boolean().default(false),
  agentTracking: z.boolean().default(false), agentIdleMinutes: z.coerce.number().int().min(1, "Idle time is at least 1 minute.").max(30, "Idle time is at most 30 minutes.").default(5),
});
export async function saveSettings(me: Me, raw: Settings) {
  needAdmin(me);
  const value = settingsSchema.parse(raw);
  if (value.lunchFrom >= value.lunchTo) throw new UserError("Lunch must end after it starts.");
  await db.hrSetting.upsert({ where: { key: "settings" }, update: { value }, create: { key: "settings", value } });
  invalidateSettings();
  await audit(me, "Settings saved");
}
export async function togglePerm(me: Me, role: string, moduleId: string) {
  needAdmin(me);
  const r = z.enum(HR_ROLES).exclude(["admin"]).parse(role);
  const m = z.enum(MODULES.map((x) => x.id) as [string, ...string[]]).parse(moduleId) as Perms["hr"][number];
  const perms = await loadPerms();
  const on = perms[r].includes(m);
  perms[r] = on ? perms[r].filter((x) => x !== m) : [...perms[r], m];
  await db.hrSetting.upsert({ where: { key: "perms" }, update: { value: perms }, create: { key: "perms", value: perms } });
  invalidateSettings();
  await audit(me, "Permission " + (on ? "revoked" : "granted"), `${r} · ${m}`);
}
export async function auditLog(me: Me, take = 200) {
  needAdmin(me);
  const rows = await db.staffAudit.findMany({ orderBy: { at: "desc" }, take });
  return rows.map((a) => ({ id: a.id, at: a.at.toISOString(), who: a.staffName, action: a.action.replace(/^HRMS · /, ""), detail: a.detail ?? "" }));
}
export { loadSettings };
