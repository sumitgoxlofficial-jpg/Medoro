import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import type { Ctx } from "@/server/context";
import { createMedicine, receiveBatch } from "@/domain/inventory/service";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg, createDepartment } from "@/domain/hms/org/service";
import { registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor } from "@/domain/hms/doctor/service";
import { createPrescription, openEncounter } from "@/domain/hms/encounter/service";
import { dispenseHospitalPrescription, upsertDrugInteractionRule } from "@/domain/hms/pharmacy/service";
import { addDays, todayISO } from "@/lib/dates";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

describe("Medoro HMS Phase 5 Hospital Pharmacy PostgreSQL integration", () => {
  let ownerCtx: Ctx;
  let ownerHms: HmsCtx;
  let hospitalId: string;
  let departmentId: string;
  let doctorId: string;
  let patientId: string;
  let medAzithroId: string;
  let batchEarlyId: string;

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    ownerCtx = await ctxFor("Owner", "Main");
    ownerHms = toHmsCtx(ownerCtx);

    const { hospital } = await bootstrapHospitalOrg(ownerHms, {
      orgCode: "PHM",
      orgName: "Pharmacy Integrated Hospital",
      firstHospital: { code: "MAIN", name: "Main Campus", branchId: ownerCtx.branchId, bedCapacity: 250 },
    });
    hospitalId = hospital.id;

    const dept = await createDepartment(ownerHms, {
      hospitalId,
      code: "MED",
      name: "General Medicine",
      category: "clinical",
    });
    departmentId = dept.id;

    const profile = await createClinicalDoctor(ownerHms, {
      primaryHospitalId: hospitalId,
      departmentId,
      fullName: "Arvind Kulkarni",
      qualification: "MD (Medicine)",
      registrationNo: "NMC-2026-88412",
      specialization: "Internal Medicine",
    });
    doctorId = profile.id;

    const pat = await registerPatient(ownerHms, {
      hospitalId,
      firstName: "Meena",
      lastName: "Verma",
      dob: "1979-03-10",
      gender: "female",
      phone: "9811223344",
    });
    patientId = pat.id;

    const baseMed = { form: "Tablet" as const, manufacturer: "Cipla", pack: "5", gstRate: 12, reorderLevel: 5, barcode: "8901234567890", hsn: "3004", rack: "R1" };
    medAzithroId = await createMedicine(ownerCtx, {
      ...baseMed,
      name: "Azithral 500",
      generic: "Azithromycin",
      strength: "500 mg",
      mrp: "119.50",
      schedule: "H1",
    });

    await receiveBatch(ownerCtx, {
      medicineId: medAzithroId,
      batchNo: "AZ-EARLY",
      expiry: addDays(todayISO(), 60),
      qty: 4,
      cost: "60.00",
      mrp: "119.50",
      supplierId: null,
      invoiceNo: "",
    });
    await receiveBatch(ownerCtx, {
      medicineId: medAzithroId,
      batchNo: "AZ-LATE",
      expiry: addDays(todayISO(), 365),
      qty: 10,
      cost: "60.00",
      mrp: "119.50",
      supplierId: null,
      invoiceNo: "",
    });
    batchEarlyId = (await db.batch.findFirstOrThrow({ where: { batchNo: "AZ-EARLY" } })).id;
  });

  it("dispenses signed H1 Rx via FEFO + commitSale, logs immutable ControlledMedicineLog & updates Rx status", async () => {
    await upsertDrugInteractionRule(ownerHms, {
      ingredientA: "azithromycin",
      ingredientB: "amiodarone",
      severity: "major",
      description: "Additive QT prolongation risk.",
      active: true,
    });

    const encounter = await openEncounter(ownerHms, {
      hospitalId,
      departmentId,
      doctorId,
      patientId,
      encounterType: "opd",
    });

    const rx = await createPrescription(ownerHms, {
      hospitalId,
      encounterId: encounter.id,
      signAndSend: true,
      lines: [
        {
          medicineId: medAzithroId,
          medicineName: "Azithral 500",
          genericName: "Azithromycin",
          dosage: "500mg",
          frequency: "OD",
          durationDays: 2,
          quantity: 2,
        },
      ],
    });

    const rxLine = rx.lines[0]!;

    // Controlled H1 dispense without witness must fail
    await expect(
      dispenseHospitalPrescription(ownerHms, ownerCtx, {
        hospitalId,
        prescriptionId: rx.id,
        idempotencyKey: `HMS_P5_${randomUUID().replace(/-/g, "")}`,
        pay: { mode: "cash" },
        lines: [{ prescriptionLineId: rxLine.id, medicineId: medAzithroId, qty: 2, unit: "pack" }],
      }),
    ).rejects.toThrow(/witness/i);

    // Valid H1 dispense with witness
    const result = await dispenseHospitalPrescription(ownerHms, ownerCtx, {
      hospitalId,
      prescriptionId: rx.id,
      idempotencyKey: `HMS_P5_${randomUUID().replace(/-/g, "")}`,
      pay: { mode: "upi", ref: "UTR998877" },
      barcodeVerified: true,
      witnessName: "Nurse Sunita Rao",
      counselingNotes: "Complete full 2-pack course after meals",
      lines: [{ prescriptionLineId: rxLine.id, medicineId: medAzithroId, qty: 2, unit: "pack" }],
    });

    expect(result.dispense.dispenseNo).toMatch(/^HPH-/);
    expect(result.dispense.status).toBe("completed");
    expect(result.sale.invoiceNo).toBeTruthy();

    // FEFO must deduct AZ-EARLY first (4 -> 2)
    const earlyAfter = await db.batch.findUniqueOrThrow({ where: { id: batchEarlyId } });
    expect(earlyAfter.qtyAvailable).toBe(2);

    // PrescriptionOrder marked dispensed
    const updatedRx = await db.prescriptionOrder.findUniqueOrThrow({
      where: { id: rx.id },
      include: { lines: true },
    });
    expect(updatedRx.status).toBe("dispensed");
    expect(updatedRx.lines[0]?.dispensedQty).toBe(2);

    // ControlledMedicineLog created and append-only trigger rejects updates/deletes
    const h1Log = await db.controlledMedicineLog.findFirstOrThrow({
      where: { hospitalId, saleId: result.sale.saleId },
    });
    expect(h1Log.schedule).toBe("H1");
    expect(h1Log.witnessName).toBe("Nurse Sunita Rao");
    await expect(db.controlledMedicineLog.delete({ where: { id: h1Log.id } })).rejects.toThrow(/append-only/i);
  });
});
