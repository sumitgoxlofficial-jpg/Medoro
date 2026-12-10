import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { createPharmacy } from "@/domain/identity/service";
import { purgeTenant } from "@/domain/system/deletion";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg, grantUserHospitalAccess } from "@/domain/hms/org/service";
import { addPatientAllergy, registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor, upsertDoctorSchedule } from "@/domain/hms/doctor/service";
import { bookAppointment, checkInAppointment } from "@/domain/hms/opd/service";
import { addDiagnosis, createPrescription, openEncounter, saveClinicalNote, signAndCompleteEncounter, signClinicalNote } from "@/domain/hms/encounter/service";
import { collectLabSample, createLabTestCatalog, registerDirectLabOrder } from "@/domain/hms/lis/service";
import { admitIpdPatient, createWardWithBeds, recordNursingEntry, registerEmergencyVisit } from "@/domain/hms/ipd/service";
import { createHospitalInvoice, recordHospitalPayment } from "@/domain/hms/billing/service";
import { addDays, todayISO } from "@/lib/dates";
import type { Ctx } from "@/server/context";
import { createMedicine, receiveBatch } from "@/domain/inventory/service";

/**
 * The public "Try the live demo" hospital.
 *
 * A separate tenant, MEDORO-DEMO, holding only fictional people (names below are invented; phone numbers are in a
 * reserved-looking 90000xxxxx block and emails use the .invalid TLD). Visitors are signed in as a read-only user
 * (isSupport, so every change and download is refused on the server). The daily job wipes the tenant and seeds it
 * again, so the demo always shows a fresh "today".
 *
 * Off unless HMS_DEMO=1, so self-hosted hospital servers never get a demo tenant.
 */
export const DEMO_CODE = "MEDORO-DEMO";
/** The logins a visitor can try. `role` is the HMS role whose screens and permissions the visitor gets. */
export const DEMO_LOGINS = [
  { key: "admin", role: "MedicalSuperintendent", label: "Hospital administrator", blurb: "Every module, command centre, beds and revenue" },
  { key: "doctor", role: "Doctor", label: "Doctor", blurb: "My OPD patients, doctor desk, notes and e-prescriptions" },
  { key: "nurse", role: "Nurse", label: "Nurse", blurb: "Ward and ICU patients, vitals, MAR and handover" },
  { key: "reception", role: "Receptionist", label: "Reception & registration", blurb: "UHID registration, appointments and OPD tokens" },
  { key: "lab", role: "LabTechnician", label: "Laboratory", blurb: "Sample collection, processing and results" },
  { key: "pharmacy", role: "Pharmacist", label: "Hospital pharmacy", blurb: "Prescription queue, FEFO dispensing and controlled drugs" },
  { key: "billing", role: "BillingClerk", label: "Billing & cashier", blurb: "OPD and IPD bills, payments and TPA claims" },
] as const;
export type DemoLoginKey = (typeof DEMO_LOGINS)[number]["key"];
export const demoEnabled = (env: Record<string, string | undefined> = process.env) => env.HMS_DEMO === "1";

const FIRST = ["Aarav", "Diya", "Kabir", "Ishita", "Vihaan", "Ananya", "Reyansh", "Meher", "Arjun", "Saanvi", "Dhruv", "Kiara", "Yuvan", "Tara", "Neel", "Riya", "Advait", "Zoya", "Krish", "Myra"];
const LAST = ["Demo-Sharma", "Demo-Iyer", "Demo-Khan", "Demo-Patel", "Demo-Rao", "Demo-Singh", "Demo-Das", "Demo-Menon", "Demo-Gill", "Demo-Bose"];
const COMPLAINTS = ["Fever for 3 days", "Chest pain on exertion", "Knee pain", "Persistent cough", "Headache and dizziness", "Abdominal pain", "Follow-up after surgery", "Skin rash", "Back pain", "Routine diabetes review"];

async function ownerCtx(tenantId: string): Promise<{ hms: HmsCtx; ctx: Ctx }> {
  const t = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const u = await db.user.findFirstOrThrow({ where: { tenantId, isSupport: false }, include: { role: true }, orderBy: { createdAt: "asc" } });
  const br = await db.branch.findFirstOrThrow({ where: { tenantId }, orderBy: { createdAt: "asc" } });
  const ctx: Ctx = {
    tenantId, tenantName: t.name, userId: u.id, userName: u.name, userEmail: u.email ?? "", realRole: "Owner", role: "Owner",
    perms: u.role.permissions, branchId: br.id, branchName: br.name, branchCode: br.code, branches: [{ id: br.id, name: br.name, code: br.code }],
    lang: "en", sessionId: "demo-seed", counterId: null, counterName: null,
  };
  return { hms: toHmsCtx(ctx), ctx };
}

/** Builds the demo hospital from scratch. Returns the tenant id. */
export async function seedDemoHospital(): Promise<string> {
  const r = await createPharmacy({
    pharmacy: { name: "Medoro Demo Hospital", code: DEMO_CODE, gstin: "", dl: "DEMO-REG-0001", pharmacist: "", address: "Demo Campus, Pune, Maharashtra", lang: "en" },
    owner: { name: "Demo Administrator", email: "demo-admin@medoro.invalid", phone: "9000000000", password: randomBytes(24).toString("base64url") },
    deployment: "cloud",
    branches: [{ name: "Main Campus", counters: 1 }],
    invites: [],
    backupKey: randomBytes(32).toString("base64url"),
    kitAck: true,
  } as never, { signup: true, product: "hospital" });
  const tenant = await db.tenant.findUniqueOrThrow({ where: { code: r.tenantCode } });
  await db.tenant.update({ where: { id: tenant.id }, data: { settings: { ...((tenant.settings as object) ?? {}), demo: true, seededOn: todayISO() } } });
  const { hms: c, ctx: shop } = await ownerCtx(tenant.id);

  const { hospital } = await bootstrapHospitalOrg(c, {
    orgCode: "DEMO", orgName: "Medoro Demo Hospital", legalName: "Medoro Demo Hospital (fictional)",
    firstHospital: { code: "MAIN", name: "Main Campus", city: "Pune", state: "Maharashtra", bedCapacity: 120, branchId: shop.branchId },
  } as never);
  const hospitalId = hospital.id;
  const depts = await db.hospitalDepartment.findMany({ where: { hospitalId }, orderBy: { code: "asc" } });
  const dept = (code: string) => depts.find((d) => d.code === code) ?? depts[0]!;

  const today = todayISO();
  const dow = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  const doctorSpecs = [
    ["Dr. Nisha Demo-Kulkarni", "MD General Medicine", "General Medicine", "GEN-MED", "OPD-11"],
    ["Dr. Arvind Demo-Nair", "MD Emergency Medicine", "Emergency Medicine", "CASUALTY", "ER-1"],
    ["Dr. Farah Demo-Qureshi", "MD Medicine, DM Endocrinology", "Diabetes & Endocrinology", "GEN-MED", "OPD-12"],
    ["Dr. Vikram Demo-Joshi", "MD Anaesthesia, IDCCM", "Critical Care", "ICU", "ICU-1"],
  ] as const;
  const doctors: { id: string; departmentId: string }[] = [];
  for (const [i, [fullName, qualification, specialization, code, roomNo]] of doctorSpecs.entries()) {
    const departmentId = dept(code).id;
    const d = await createClinicalDoctor(c, {
      primaryHospitalId: hospitalId, departmentId, fullName, qualification, specialization,
      registrationNo: `DEMO-NMC-${1001 + i}`, consultationFeeRupees: 500 + i * 100, followUpFeeRupees: 250,
    });
    await upsertDoctorSchedule(c, { doctorId: d.id, hospitalId, departmentId, dayOfWeek: dow, startTime: "09:00", endTime: "17:00", roomNo, slotMinutes: 15 });
    doctors.push({ id: d.id, departmentId });
  }
  // OPD appointments go to the two outpatient physicians.
  const opdDoctors = [doctors[0]!, doctors[2]!];

  const general = await createWardWithBeds(c, { hospitalId, code: "GW-A", name: "General Ward A", wardType: "general", dailyRateRupees: 1500, bedCount: 12, bedType: "standard" });
  const icu = await createWardWithBeds(c, { hospitalId, code: "ICU-1", name: "Medical ICU", wardType: "icu", dailyRateRupees: 6500, bedCount: 6, bedType: "icu_ventilator" });

  const patients = [];
  for (let i = 0; i < 20; i++) {
    const p = await registerPatient(c, {
      hospitalId, firstName: FIRST[i]!, lastName: LAST[i % LAST.length]!, gender: i % 2 ? "female" : "male",
      dob: `${1950 + ((i * 7) % 60)}-0${(i % 9) + 1}-1${i % 9}`, phone: `90000${String(10001 + i).slice(-5)}`,
      bloodGroup: ["A+", "B+", "O+", "AB+", "O-"][i % 5],
    } as never);
    patients.push(p.id);
  }
  await addPatientAllergy(c, { patientId: patients[0]!, hospitalId, allergenType: "drug", allergenName: "Penicillin", severity: "severe" });

  // Hospital pharmacy stock: two batches per medicine so FEFO picks the earlier expiry.
  const base = { form: "Tablet" as const, manufacturer: "Demo Pharma (fictional)", pack: "10", gstRate: 12, reorderLevel: 20, hsn: "3004", rack: "P1" };
  const meds: Record<string, string> = {};
  for (const [name, generic, strength, mrp] of [["Demo-Paracetamol 650", "Paracetamol", "650 mg", "30.00"], ["Demo-Metformin 500", "Metformin", "500 mg", "45.00"], ["Demo-Azithromycin 500", "Azithromycin", "500 mg", "120.00"]] as const) {
    const id = await createMedicine(shop, { ...base, name, generic, strength, mrp, barcode: "", schedule: generic === "Azithromycin" ? "H1" : "" } as never);
    meds[generic] = id;
    for (const [n, days, qty] of [["A", 75, 40], ["B", 400, 200]] as const) {
      await receiveBatch(shop, { medicineId: id, batchNo: `DEMO-${generic.slice(0, 3).toUpperCase()}-${n}`, expiry: addDays(todayISO(), days), qty, cost: (Number(mrp) * 0.6).toFixed(2), mrp, supplierId: null, invoiceNo: "" } as never);
    }
  }
  const RX = [
    { medicineId: meds.Paracetamol, medicineName: "Demo-Paracetamol 650", genericName: "Paracetamol", dosage: "1 tab", frequency: "1-1-1", durationDays: 3, quantity: 9 },
    { medicineId: meds.Metformin, medicineName: "Demo-Metformin 500", genericName: "Metformin", dosage: "1 tab", frequency: "1-0-1", durationDays: 30, quantity: 60 },
    { medicineId: meds.Azithromycin, medicineName: "Demo-Azithromycin 500", genericName: "Azithromycin", dosage: "1 tab", frequency: "1-0-0", durationDays: 3, quantity: 3 },
  ];

  // OPD: 12 appointments today, 8 checked in, 3 consulted with signed notes and prescriptions.
  for (let i = 0; i < 12; i++) {
    const doc = opdDoctors[i % opdDoctors.length]!;
    const slot = Math.floor(i / 2), h = 9 + Math.floor(slot / 4), m = (slot % 4) * 15;
    const start = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    const end = `${String(m === 45 ? h + 1 : h).padStart(2, "0")}:${String((m + 15) % 60).padStart(2, "0")}`;
    const { appointment } = await bookAppointment(c, {
      hospitalId, departmentId: doc.departmentId, doctorId: doc.id, patientId: patients[i]!, appointmentDate: today,
      slotStartTime: start, slotEndTime: end, bookingSource: i % 3 ? "online" : "walk_in", chiefComplaint: COMPLAINTS[i % COMPLAINTS.length],
    } as never);
    if (i >= 8) continue;
    await checkInAppointment(c, appointment.id, hospitalId);
    if (i >= 3) continue;
    const enc = await openEncounter(c, { hospitalId, departmentId: doc.departmentId, doctorId: doc.id, patientId: patients[i]!, appointmentId: appointment.id });
    const note = await saveClinicalNote(c, { encounterId: enc.id, hospitalId, subjective: COMPLAINTS[i % COMPLAINTS.length]!, objective: "Temp 37.9 C, SpO2 98%, BP 128/82", assessment: "Viral fever, under observation", plan: "Symptomatic care, CBC, review in 3 days", vitalsTempC: 37.9, vitalsSpo2: 98 } as never);
    await signClinicalNote(c, note.id, hospitalId);
    await addDiagnosis(c, { encounterId: enc.id, hospitalId, icdCode: "B34.9", description: "Viral infection, unspecified", diagnosisType: "provisional", isPrimary: true });
    await createPrescription(c, { encounterId: enc.id, hospitalId, signNow: true, lines: [RX[0]!, RX[i % 2 ? 1 : 2]!] } as never);
    await signAndCompleteEncounter(c, { encounterId: enc.id, hospitalId, followUpNotes: "Review with CBC report" } as never);
  }

  // Laboratory: catalogue + pending samples.
  const cbc = await createLabTestCatalog(c, {
    testCode: "CBC", testName: "Complete Blood Count", category: "hematology", sampleType: "whole_blood", containerType: "EDTA", tatMinutes: 90, priceRupees: 450,
    parameters: [{ parameterCode: "HB", parameterName: "Hemoglobin", unit: "g/dL", ranges: [{ gender: "male", normalLow: 13.5, normalHigh: 17.5, criticalLow: 7, criticalHigh: 21 }, { gender: "female", normalLow: 12, normalHigh: 15.5, criticalLow: 7, criticalHigh: 21 }] }],
  } as never);
  for (let i = 0; i < 5; i++) {
    const order = await registerDirectLabOrder(c, { hospitalId, patientId: patients[i]!, testCatalogId: cbc.id, testCode: "CBC", priority: i === 0 ? "urgent" : "routine" } as never);
    if (i < 3) await collectLabSample(c, { hospitalId, patientId: patients[i]!, orderIds: [order.id], sampleType: "whole_blood", containerType: "EDTA" });
  }

  // Emergency + IPD: one red-triage arrival admitted to ICU, three ward admissions, nursing vitals, one paid bill.
  const er = await registerEmergencyVisit(c, { hospitalId, patientId: patients[12]!, doctorId: doctors[1]!.id, triageLevel: "red_resuscitation", arrivalMode: "ambulance", chiefComplaint: "Acute chest pain" });
  await registerEmergencyVisit(c, { hospitalId, patientId: patients[13]!, triageLevel: "yellow_urgent", arrivalMode: "walk_in", chiefComplaint: "Fall at home, wrist pain" } as never);
  const icuAdm = await admitIpdPatient(c, { hospitalId, departmentId: doctors[3]!.departmentId, patientId: patients[12]!, attendingDoctorId: doctors[3]!.id, emergencyVisitId: er.id, bedId: icu.beds[0]!.id, admissionType: "emergency" });
  await recordNursingEntry(c, { hospitalId, admissionId: icuAdm.id, recordType: "vitals", vitalsBpSystolic: 104, vitalsSpo2: 95, intakeMl: 400, outputMl: 350 } as never);
  for (let i = 0; i < 3; i++) {
    const adm = await admitIpdPatient(c, { hospitalId, departmentId: dept("GEN-MED").id, patientId: patients[14 + i]!, attendingDoctorId: doctors[0]!.id, bedId: general.beds[i]!.id, admissionType: "elective" } as never);
    if (i === 0) {
      const inv = await createHospitalInvoice(c, { hospitalId, patientId: patients[14]!, admissionId: adm.id, billingType: "ipd", lines: [{ description: "General ward bed", category: "ipd_bed", qty: 2, unitRateRupees: 1500 }] } as never);
      await recordHospitalPayment(c, { hospitalId, invoiceId: inv.id, kind: "payment", mode: "upi", amountRupees: 1500 });
    }
  }

  // One read-only visitor per role. The demo Doctor login is Dr Nisha's account, so "my patients" is real.
  for (const l of DEMO_LOGINS) {
    const role = await db.role.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: l.role } },
      create: { tenantId: tenant.id, name: l.role, permissions: ["reports"], locked: true },
      update: {},
    });
    const visitor = await db.user.create({ data: { tenantId: tenant.id, name: `Demo ${l.label} (read-only)`, employeeNo: `DEMO-${l.key.toUpperCase()}`, roleId: role.id, isSupport: true, active: true, branchIds: [] } });
    await grantUserHospitalAccess(c, { userId: visitor.id, hospitalId, scopeType: "hospital", canBreakGlass: false } as never);
    if (l.key === "doctor") await db.doctorProfile.update({ where: { id: doctors[0]!.id }, data: { userId: visitor.id } });
  }
  return tenant.id;
}

let rebuilding: Promise<string> | null = null;

/** Wipes and rebuilds the demo hospital. One rebuild at a time per server. */
export function resetDemoHospital(): Promise<string> {
  rebuilding ??= (async () => {
    try {
      const old = await db.tenant.findUnique({ where: { code: DEMO_CODE } });
      if (old) {
        if (!(old.settings as { demo?: boolean } | null)?.demo) throw new Error(`Tenant ${DEMO_CODE} exists but is not marked as the demo; refusing to delete it.`);
        await purgeTenant(old.id);
      }
      const id = await seedDemoHospital();
      log.info("HMS demo hospital rebuilt.", { tenantId: id });
      return id;
    } finally { rebuilding = null; }
  })();
  return rebuilding;
}

const stale = (settings: unknown, now: Date) => (settings as { seededOn?: string } | null)?.seededOn !== todayISO(now);

/** Scheduled: rebuilds the demo once a day so "today" always has fresh OPD, lab and ward activity. */
export async function demoTick(now = new Date()) {
  if (!demoEnabled()) return;
  const t = await db.tenant.findUnique({ where: { code: DEMO_CODE }, select: { settings: true } });
  if (!t || stale(t.settings, now)) await resetDemoHospital();
}

/** The read-only visitor for one demo login, (re)building the demo first if it is missing or from an earlier day. */
export async function demoVisitor(key: string = "admin", now = new Date()): Promise<{ id: string; tokenVersion: number }> {
  const login = DEMO_LOGINS.find((l) => l.key === key) ?? DEMO_LOGINS[0];
  let t = await db.tenant.findUnique({ where: { code: DEMO_CODE } });
  if (!t || stale(t.settings, now)) { await resetDemoHospital(); t = await db.tenant.findUniqueOrThrow({ where: { code: DEMO_CODE } }); }
  if (!(t.settings as { demo?: boolean } | null)?.demo) throw new Error("Demo tenant is not marked as a demo.");
  return db.user.findFirstOrThrow({ where: { tenantId: t.id, isSupport: true, active: true, employeeNo: `DEMO-${login.key.toUpperCase()}` }, select: { id: true, tokenVersion: true } });
}
