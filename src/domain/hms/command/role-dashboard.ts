import { db } from "@/server/db";
import { todayISO } from "@/lib/dates";
import { HmsForbiddenError } from "../permissions";
import type { HmsCtx } from "../context";

/**
 * Dedicated, role-specific landing dashboards for hospital staff (doctor, nurse, reception, lab, radiology,
 * blood bank, billing, records, pharmacy). Every figure is computed from tenant- and hospital-scoped queries;
 * nothing is hard-coded. Roles without a dedicated dashboard (owner, superintendent, admin) get `null` and keep
 * the organisation overview.
 */

export type DashTone = "normal" | "warn" | "critical";
export type DashTile = { label: string; value: string | number; hint?: string; tone?: DashTone; href?: string };
export type DashRow = { primary: string; secondary?: string; badge?: string; href?: string };
export type DashList = { title: string; empty: string; rows: DashRow[]; href?: string };
export type RoleDashboard = {
  role: string;
  title: string;
  subtitle: string;
  notice?: string;
  tiles: DashTile[];
  lists: DashList[];
  actions: { label: string; href: string }[];
};

export const DEDICATED_DASHBOARD_ROLES = [
  "Doctor",
  "Nurse",
  "Receptionist",
  "Radiologist",
  "BloodBankOfficer",
  "BillingClerk",
  "LabTechnician",
  "Pathologist",
  "MedicalRecordsOfficer",
  "Pharmacist",
] as const;

const IST_OFFSET_MS = 5.5 * 3600_000;
const rupees = (paise: bigint | number | null | undefined) =>
  `₹${(Number(paise ?? 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const pt = (p: { fullName: string; uhid: string } | null | undefined) => (p ? `${p.fullName} · ${p.uhid}` : "Unknown patient");
const tone = (n: number, warnAt = 1, critAt = Infinity): DashTone => (n >= critAt ? "critical" : n >= warnAt ? "warn" : "normal");
const PATIENT = { select: { fullName: true, uhid: true } } as const;

async function hospitalScope(ctx: HmsCtx) {
  const isOrgAdmin = ctx.hmsPerms.has("hms.org.manage") || (ctx.realRole === "Owner" && ctx.role === "Owner");
  if (isOrgAdmin) return {};
  const ids = (
    await db.userHospitalAccess.findMany({
      where: { tenantId: ctx.tenantId, userId: ctx.userId, active: true },
      select: { hospitalId: true },
    })
  ).map((x) => x.hospitalId);
  return ids.length > 0 ? { hospitalId: { in: ids } } : {};
}

export async function getRoleDashboard(ctx: HmsCtx): Promise<RoleDashboard | null> {
  if (ctx.hmsPerms.size === 0) throw new HmsForbiddenError("hms.patient.view", "Access denied to Medoro HMS workspace.");
  if (!(DEDICATED_DASHBOARD_ROLES as readonly string[]).includes(ctx.role)) return null;

  const scope = await hospitalScope(ctx);
  const base = { tenantId: ctx.tenantId, ...scope };
  const today = new Date(`${todayISO()}T00:00:00.000Z`);
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const in7 = new Date(today.getTime() + 7 * 86_400_000);
  // Date-only columns (appointmentDate, queueDate) use the IST business date; timestamp columns use the matching
  // IST day window, so "today" is consistent around midnight and not shifted by the server's time zone.
  const todayRange = { gte: today, lt: tomorrow };
  const dayStart = new Date(today.getTime() - IST_OFFSET_MS);
  const dayTs = { gte: dayStart, lt: new Date(dayStart.getTime() + 86_400_000) };

  switch (ctx.role) {
    case "Doctor": {
      const profile = await db.doctorProfile.findFirst({
        where: { tenantId: ctx.tenantId, userId: ctx.userId, status: { not: "inactive" } },
        select: { id: true, fullName: true, specialization: true },
      });
      const mine = profile ? { doctorId: profile.id } : { doctorId: "__no_profile__" };
      const [appts, queue, labs, rx, enc, admitted] = await Promise.all([
        db.opdAppointment.findMany({
          where: { ...base, ...mine, appointmentDate: todayRange, status: { notIn: ["cancelled", "no_show"] } },
          orderBy: { slotStartTime: "asc" },
          take: 8,
          include: { patient: PATIENT },
        }),
        db.opdQueueToken.count({ where: { ...base, ...mine, queueDate: todayRange, status: { notIn: ["completed", "cancelled", "skipped", "no_show"] } } }),
        db.labOrderRequest.findMany({
          where: { ...base, ...mine, status: "verified", createdAt: { gte: new Date(today.getTime() - 3 * 86_400_000) } },
          orderBy: { createdAt: "desc" },
          take: 6,
          include: { patient: PATIENT },
        }),
        db.prescriptionOrder.count({ where: { ...base, ...mine, signedAt: null, status: { notIn: ["cancelled"] } } }),
        db.clinicalEncounter.count({ where: { ...base, ...mine, signedAt: null, status: { notIn: ["cancelled", "closed", "completed"] } } }),
        db.ipdAdmission.count({ where: { ...base, status: { in: ["admitted", "icu", "discharge_planned"] } } }),
      ]);
      return {
        role: ctx.role,
        title: profile ? `Dr. ${profile.fullName.replace(/^Dr\.?\s*/i, "")}` : "Doctor workspace",
        subtitle: profile?.specialization ? `${profile.specialization} · today's consultations` : "Today's consultations",
        notice: profile
          ? undefined
          : "Your login is not linked to a doctor profile yet, so your personal queue is empty. Ask the hospital admin to link your account in Doctors Directory.",
        tiles: [
          { label: "My appointments today", value: appts.length, href: "/hms/opd" },
          { label: "Patients waiting", value: queue, tone: tone(queue, 5, 12), href: "/hms/opd" },
          { label: "Results ready to review", value: labs.length, hint: "Verified, last 3 days", href: "/hms/lis" },
          { label: "Unsigned notes", value: enc, tone: tone(enc), hint: "Encounters awaiting signature", href: "/hms/doctor-desk" },
          { label: "Unsigned prescriptions", value: rx, tone: tone(rx), href: "/hms/doctor-desk" },
          { label: "Admitted patients", value: admitted, href: "/hms/ipd" },
        ],
        lists: [
          {
            title: "Today's appointments",
            empty: "No appointments booked for you today.",
            href: "/hms/opd",
            rows: appts.map((a) => ({ primary: pt(a.patient), secondary: `${a.slotStartTime ?? ""} · ${a.chiefComplaint ?? "OPD visit"}`.trim(), badge: a.status, href: "/hms/doctor-desk" })),
          },
          {
            title: "Verified results to review",
            empty: "No new verified results.",
            href: "/hms/lis",
            rows: labs.map((l) => ({ primary: pt(l.patient), secondary: l.testName, badge: l.priority })),
          },
        ],
        actions: [
          { label: "Open Doctor Desk", href: "/hms/doctor-desk" },
          { label: "OPD queue", href: "/hms/opd" },
          { label: "Find patient", href: "/hms/patients" },
        ],
      };
    }

    case "Nurse": {
      const [admissions, critical, recent, er] = await Promise.all([
        db.ipdAdmission.findMany({
          where: { ...base, status: { in: ["admitted", "icu", "discharge_planned"] } },
          orderBy: { admittedAt: "desc" },
          take: 8,
          include: { patient: PATIENT, department: { select: { name: true } } },
        }),
        db.labCriticalAlert.count({ where: { ...base, acknowledgedAt: null } }),
        db.nursingRecord.count({ where: { ...base, recordedAt: dayTs } }),
        db.emergencyVisit.count({ where: { ...base, status: { notIn: ["discharged", "admitted", "closed", "cancelled"] } } }),
      ]);
      const all = await db.ipdAdmission.count({ where: { ...base, status: { in: ["admitted", "icu", "discharge_planned"] } } });
      const icu = await db.ipdAdmission.count({ where: { ...base, status: "icu" } });
      return {
        role: ctx.role,
        title: "Nursing station",
        subtitle: "Ward patients, vitals and escalations",
        tiles: [
          { label: "Patients under care", value: all, href: "/hms/ipd" },
          { label: "In ICU", value: icu, tone: tone(icu, 1, 8), href: "/hms/ipd" },
          { label: "Unacknowledged critical alerts", value: critical, tone: critical ? "critical" : "normal", href: "/hms/lis" },
          { label: "Emergency cases open", value: er, tone: tone(er, 1, 6), href: "/hms/ipd" },
          { label: "Nursing entries today", value: recent },
        ],
        lists: [
          {
            title: "Admitted patients",
            empty: "No admitted patients.",
            href: "/hms/ipd",
            rows: admissions.map((a) => ({ primary: pt(a.patient), secondary: a.department?.name ?? "Ward", badge: a.status, href: "/hms/ipd" })),
          },
        ],
        actions: [
          { label: "Ward & vitals", href: "/hms/ipd" },
          { label: "Find patient", href: "/hms/patients" },
        ],
      };
    }

    case "Receptionist": {
      const [today_, waiting, prereg, newPatients, preRows, apptRows] = await Promise.all([
        db.opdAppointment.count({ where: { ...base, appointmentDate: todayRange, status: { notIn: ["cancelled"] } } }),
        db.opdQueueToken.count({ where: { ...base, queueDate: todayRange, status: "waiting" } }),
        db.opdPreRegistration.count({ where: { ...base, status: "pending" } }),
        db.patient.count({ where: { tenantId: ctx.tenantId, createdAt: dayTs, ...(scope.hospitalId ? { registeredHospitalId: scope.hospitalId } : {}) } }),
        db.opdPreRegistration.findMany({ where: { ...base, status: "pending" }, orderBy: { createdAt: "asc" }, take: 6, include: { department: { select: { name: true } } } }),
        db.opdAppointment.findMany({ where: { ...base, appointmentDate: todayRange, status: { notIn: ["cancelled"] } }, orderBy: { slotStartTime: "asc" }, take: 6, include: { patient: PATIENT, doctor: { select: { fullName: true } } } }),
      ]);
      return {
        role: ctx.role,
        title: "Front desk",
        subtitle: "Registration, appointments and queue",
        tiles: [
          { label: "Appointments today", value: today_, href: "/hms/opd" },
          { label: "Waiting in queue", value: waiting, tone: tone(waiting, 8, 20), href: "/hms/opd" },
          { label: "Online pre-registrations to confirm", value: prereg, tone: tone(prereg), href: "/hms/opd" },
          { label: "New patients registered today", value: newPatients, href: "/hms/patients" },
        ],
        lists: [
          {
            title: "Pre-registration slips awaiting confirmation",
            empty: "No pending online pre-registrations.",
            href: "/hms/opd",
            rows: preRows.map((p) => ({ primary: p.preRegNo, secondary: `${p.department?.name ?? "OPD"} · ${p.slotStartTime ?? ""}`.trim(), badge: p.status })),
          },
          {
            title: "Today's appointments",
            empty: "No appointments today.",
            href: "/hms/opd",
            rows: apptRows.map((a) => ({ primary: pt(a.patient), secondary: `Dr. ${a.doctor.fullName.replace(/^Dr\.?\s*/i, "")} · ${a.slotStartTime ?? ""}`.trim(), badge: a.status })),
          },
        ],
        actions: [
          { label: "Book / walk-in", href: "/hms/opd" },
          { label: "Register patient", href: "/hms/patients" },
          { label: "Queue display", href: "/hms/opd/display" },
        ],
      };
    }

    case "LabTechnician":
    case "Pathologist": {
      const [pendingOrders, urgent, samples, toVerify, critical, verifyRows, criticalRows] = await Promise.all([
        db.labOrderRequest.count({ where: { ...base, status: { notIn: ["verified", "cancelled"] } } }),
        db.labOrderRequest.count({ where: { ...base, status: { notIn: ["verified", "cancelled"] }, priority: { in: ["urgent", "stat"] } } }),
        db.labSample.count({ where: { ...base, status: { notIn: ["completed", "rejected"] } } }),
        db.labResultVersion.count({ where: { ...base, status: "pending_verification" } }),
        db.labCriticalAlert.count({ where: { ...base, acknowledgedAt: null } }),
        db.labResultVersion.findMany({ where: { ...base, status: "pending_verification" }, orderBy: { enteredAt: "asc" }, take: 6, include: { patient: PATIENT, labOrder: { select: { testName: true, orderNo: true } } } }),
        db.labCriticalAlert.findMany({ where: { ...base, acknowledgedAt: null }, orderBy: { createdAt: "asc" }, take: 6, include: { patient: PATIENT, labOrder: { select: { testName: true } } } }),
      ]);
      const pathologist = ctx.role === "Pathologist";
      return {
        role: ctx.role,
        title: pathologist ? "Pathology desk" : "Laboratory bench",
        subtitle: pathologist ? "Results awaiting your verification" : "Orders, samples and results",
        tiles: [
          { label: "Open lab orders", value: pendingOrders, href: "/hms/lis" },
          { label: "Urgent / STAT", value: urgent, tone: urgent ? "warn" : "normal", href: "/hms/lis" },
          { label: "Samples in process", value: samples, href: "/hms/lis" },
          { label: "Results awaiting verification", value: toVerify, tone: tone(toVerify, 1, 10), href: "/hms/lis" },
          { label: "Unacknowledged critical values", value: critical, tone: critical ? "critical" : "normal", href: "/hms/lis" },
        ],
        lists: [
          {
            title: "Awaiting verification",
            empty: "Nothing waiting for verification.",
            href: "/hms/lis",
            rows: verifyRows.map((r) => ({ primary: pt(r.patient), secondary: `${r.labOrder?.testName ?? "Test"} · ${r.labOrder?.orderNo ?? ""}`.trim(), badge: "verify" })),
          },
          {
            title: "Critical values to acknowledge",
            empty: "No unacknowledged critical values.",
            href: "/hms/lis",
            rows: criticalRows.map((r) => ({ primary: pt(r.patient), secondary: r.labOrder?.testName ?? "Critical result", badge: "critical" })),
          },
        ],
        actions: [
          { label: "Open Lab (LIS)", href: "/hms/lis" },
          { label: "Find patient", href: "/hms/patients" },
        ],
      };
    }

    case "Radiologist": {
      const [orders, scheduledToday, toReport, done, rows] = await Promise.all([
        db.radiologyOrderRequest.count({ where: { ...base, status: { notIn: ["verified", "completed", "cancelled"] } } }),
        db.radiologyStudy.count({ where: { ...base, scheduledAt: dayTs, status: { not: "cancelled" } } }),
        db.radiologyStudy.count({ where: { ...base, status: { notIn: ["verified", "cancelled", "scheduled"] } } }),
        db.radiologyStudy.count({ where: { ...base, verifiedAt: dayTs } }),
        db.radiologyStudy.findMany({ where: { ...base, status: { notIn: ["verified", "cancelled"] } }, orderBy: { createdAt: "asc" }, take: 8, include: { patient: PATIENT } }),
      ]);
      return {
        role: ctx.role,
        title: "Radiology (X-Ray · CT · MRI · USG)",
        subtitle: "Imaging orders, studies and reports",
        tiles: [
          { label: "Open imaging orders", value: orders, href: "/hms/clinical-ops" },
          { label: "Scheduled today", value: scheduledToday, href: "/hms/clinical-ops" },
          { label: "Studies awaiting report", value: toReport, tone: tone(toReport, 1, 10), href: "/hms/clinical-ops" },
          { label: "Reports verified today", value: done },
        ],
        lists: [
          {
            title: "Worklist",
            empty: "No studies in the worklist.",
            href: "/hms/clinical-ops",
            rows: rows.map((s) => ({ primary: pt(s.patient), secondary: `${s.modality} · ${s.accessionNo}`, badge: s.status, href: `/hms/clinical-ops/pacs/${s.id}` })),
          },
        ],
        actions: [{ label: "Open Radiology", href: "/hms/clinical-ops" }],
      };
    }

    case "BloodBankOfficer": {
      const [available, quarantine, unscreened, expiring, issuedToday, rows] = await Promise.all([
        db.bloodUnit.count({ where: { ...base, status: "available", expiryDate: { gte: today } } }),
        db.bloodUnit.count({ where: { ...base, status: "quarantine" } }),
        db.bloodUnit.count({ where: { ...base, screeningStatus: "pending" } }),
        db.bloodUnit.count({ where: { ...base, status: "available", expiryDate: { gte: today, lte: in7 } } }),
        db.bloodCrossmatchIssue.count({ where: { ...base, createdAt: dayTs } }),
        db.bloodUnit.findMany({ where: { ...base, status: "available", expiryDate: { gte: today, lte: in7 } }, orderBy: { expiryDate: "asc" }, take: 8 }),
      ]);
      return {
        role: ctx.role,
        title: "Blood bank",
        subtitle: "Inventory, screening and issues",
        tiles: [
          { label: "Units available", value: available, href: "/hms/clinical-ops" },
          { label: "In quarantine", value: quarantine, href: "/hms/clinical-ops" },
          { label: "Awaiting TTI screening", value: unscreened, tone: tone(unscreened, 1, 10), href: "/hms/clinical-ops" },
          { label: "Expiring within 7 days", value: expiring, tone: tone(expiring, 1, 5), href: "/hms/clinical-ops" },
          { label: "Units issued today", value: issuedToday },
        ],
        lists: [
          {
            title: "Expiring soon",
            empty: "No units expire in the next 7 days.",
            href: "/hms/clinical-ops",
            rows: rows.map((u) => ({ primary: `${u.unitNo} · ${u.bloodGroup}`, secondary: `${u.component} · expires ${u.expiryDate.toISOString().slice(0, 10)}`, badge: u.status })),
          },
        ],
        actions: [{ label: "Open Blood Bank", href: "/hms/clinical-ops" }],
      };
    }

    case "BillingClerk": {
      const [open, outstanding, paidToday, refundToday, rows] = await Promise.all([
        db.hospitalInvoice.count({ where: { ...base, status: { notIn: ["cancelled", "paid"] }, duePaise: { gt: 0 } } }),
        db.hospitalInvoice.aggregate({ where: { ...base, status: { not: "cancelled" }, duePaise: { gt: 0 } }, _sum: { duePaise: true } }),
        db.hospitalPayment.aggregate({ where: { ...base, kind: "payment", paidAt: dayTs }, _sum: { amountPaise: true } }),
        db.hospitalPayment.aggregate({ where: { ...base, kind: "refund", paidAt: dayTs }, _sum: { amountPaise: true } }),
        db.hospitalInvoice.findMany({ where: { ...base, status: { notIn: ["cancelled", "paid"] }, duePaise: { gt: 0 } }, orderBy: { createdAt: "asc" }, take: 8, include: { patient: PATIENT } }),
      ]);
      return {
        role: ctx.role,
        title: "Billing counter",
        subtitle: "Invoices, collections and dues",
        tiles: [
          { label: "Invoices with balance due", value: open, tone: tone(open, 1, 25), href: "/hms/billing" },
          { label: "Total outstanding", value: rupees(outstanding._sum.duePaise), href: "/hms/billing" },
          { label: "Collected today", value: rupees(paidToday._sum.amountPaise) },
          { label: "Refunded today", value: rupees(refundToday._sum.amountPaise), tone: Number(refundToday._sum.amountPaise ?? 0) > 0 ? "warn" : "normal" },
        ],
        lists: [
          {
            title: "Oldest unpaid invoices",
            empty: "No invoices with a balance due.",
            href: "/hms/billing",
            rows: rows.map((i) => ({ primary: `${i.invoiceNo} · ${pt(i.patient)}`, secondary: `Due ${rupees(i.duePaise)}`, badge: i.status, href: "/hms/billing" })),
          },
        ],
        actions: [
          { label: "Open Billing", href: "/hms/billing" },
          { label: "Find patient", href: "/hms/patients" },
        ],
      };
    }

    case "MedicalRecordsOfficer": {
      const [patients, newToday, docs, merges, recent] = await Promise.all([
        db.patient.count({ where: { tenantId: ctx.tenantId, status: "active", ...(scope.hospitalId ? { registeredHospitalId: scope.hospitalId } : {}) } }),
        db.patient.count({ where: { tenantId: ctx.tenantId, createdAt: dayTs, ...(scope.hospitalId ? { registeredHospitalId: scope.hospitalId } : {}) } }),
        db.patientDocument.count({ where: { ...base, uploadedAt: dayTs, deletedAt: null } }),
        db.patientMergeRequest.count({ where: { tenantId: ctx.tenantId, status: "pending", ...(scope.hospitalId ? { sourcePatient: { registeredHospitalId: scope.hospitalId } } : {}) } }),
        db.patient.findMany({ where: { tenantId: ctx.tenantId, ...(scope.hospitalId ? { registeredHospitalId: scope.hospitalId } : {}) }, orderBy: { createdAt: "desc" }, take: 8, select: { fullName: true, uhid: true, status: true, id: true } }),
      ]);
      return {
        role: ctx.role,
        title: "Medical records",
        subtitle: "Patient records, documents and merges",
        tiles: [
          { label: "Active patient records", value: patients, href: "/hms/patients" },
          { label: "Registered today", value: newToday },
          { label: "Documents added today", value: docs },
          { label: "Merge requests pending", value: merges, tone: tone(merges), href: "/hms/patients" },
        ],
        lists: [
          {
            title: "Recently registered",
            empty: "No patients registered yet.",
            href: "/hms/patients",
            rows: recent.map((p) => ({ primary: `${p.fullName} · ${p.uhid}`, badge: p.status, href: `/hms/patients/${p.id}` })),
          },
        ],
        actions: [{ label: "Patients & EHR", href: "/hms/patients" }],
      };
    }

    case "Pharmacist": {
      const [queue, partial, dispensedToday, rows] = await Promise.all([
        db.prescriptionOrder.count({ where: { ...base, status: { in: ["signed", "sent_to_pharmacy"] } } }),
        db.prescriptionOrder.count({ where: { ...base, status: "partially_dispensed" } }),
        db.hospitalPharmacyDispense.count({ where: { ...base, dispensedAt: dayTs } }),
        db.prescriptionOrder.findMany({ where: { ...base, status: { in: ["signed", "sent_to_pharmacy", "partially_dispensed"] } }, orderBy: { createdAt: "asc" }, take: 8, include: { patient: PATIENT, doctor: { select: { fullName: true } } } }),
      ]);
      return {
        role: ctx.role,
        title: "Hospital pharmacy",
        subtitle: "Prescriptions to dispense",
        tiles: [
          { label: "Prescriptions waiting", value: queue, tone: tone(queue, 5, 20), href: "/hms/pharmacy" },
          { label: "Partially dispensed", value: partial, tone: tone(partial), href: "/hms/pharmacy" },
          { label: "Dispensed today", value: dispensedToday },
        ],
        lists: [
          {
            title: "Prescription queue",
            empty: "No prescriptions waiting.",
            href: "/hms/pharmacy",
            rows: rows.map((r) => ({ primary: pt(r.patient), secondary: `Dr. ${r.doctor.fullName.replace(/^Dr\.?\s*/i, "")}`, badge: r.status, href: "/hms/pharmacy" })),
          },
        ],
        actions: [{ label: "Open Pharmacy", href: "/hms/pharmacy" }],
      };
    }

    default:
      return null;
  }
}
