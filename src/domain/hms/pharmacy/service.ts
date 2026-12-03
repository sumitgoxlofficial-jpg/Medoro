import { allocateUnits, isSellable } from "@/domain/inventory/fefo";
import { detectAllergyConflicts } from "@/domain/hms/encounter/service";
import { authorizeHms, authorizeHospitalScope, logPatientAccess, type HmsCtx } from "@/domain/hms/context";
import { commitSale } from "@/domain/sales/service";
import { isH1 } from "@/lib/rx";
import { todayISO } from "@/lib/dates";
import { UserError } from "@/server/action";
import { writeAudit } from "@/server/audit";
import type { Ctx } from "@/server/context";
import { db } from "@/server/db";
import { nextSeq, pad } from "@/server/sequence";
import { dispensePrescriptionSchema, upsertInteractionRuleSchema } from "./contracts";

export type InteractionMatch = {
  ingredientA: string;
  ingredientB: string;
  severity: "contraindicated" | "major" | "moderate" | "minor" | string;
  description: string;
  management: string | null;
};

/** Built-in baseline clinical interaction pairs evaluated alongside tenant-configured rules. */
const BASELINE_INTERACTIONS: readonly InteractionMatch[] = [
  {
    ingredientA: "warfarin",
    ingredientB: "aspirin",
    severity: "major",
    description: "Additive antiplatelet and anticoagulant effect increases major GI/intracranial bleeding risk.",
    management: "Avoid concurrent NSAID/antiplatelet therapy unless specifically indicated and INR is closely monitored.",
  },
  {
    ingredientA: "warfarin",
    ingredientB: "ibuprofen",
    severity: "major",
    description: "NSAID co-administration markedly elevates haemorrhage risk with warfarin.",
    management: "Substitute acetaminophen/paracetamol if analgesia is required.",
  },
  {
    ingredientA: "sildenafil",
    ingredientB: "nitroglycerin",
    severity: "contraindicated",
    description: "Concurrent PDE-5 inhibitor and organic nitrate can cause life-threatening hypotension.",
    management: "Contraindicated; do not dispense within 24–48 hours of nitrate administration.",
  },
  {
    ingredientA: "metformin",
    ingredientB: "contrast",
    severity: "major",
    description: "Risk of lactic acidosis when iodinated contrast is administered with metformin in renal impairment.",
    management: "Review eGFR and hold metformin 48h post-contrast where clinically indicated.",
  },
  {
    ingredientA: "tramadol",
    ingredientB: "fluoxetine",
    severity: "major",
    description: "Increased risk of serotonin syndrome and lowered seizure threshold.",
    management: "Consider non-serotonergic analgesic and monitor closely.",
  },
  {
    ingredientA: "amiodarone",
    ingredientB: "digoxin",
    severity: "major",
    description: "Amiodarone inhibits P-gp and raises serum digoxin levels toward toxicity.",
    management: "Halve digoxin dose and monitor serum levels and ECG.",
  },
];

function normalizePair(a: string, b: string): [string, string] {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  return x <= y ? [x, y] : [y, x];
}

/** Matches active medicines/generics against tenant DrugInteractionRule rows and baseline clinical rules. */
export function checkDrugInteractions(
  rules: readonly InteractionMatch[],
  drugNames: readonly string[],
): InteractionMatch[] {
  const cleanNames = drugNames.map((n) => n.trim().toLowerCase()).filter((n) => n.length >= 2);
  if (cleanNames.length < 2) return [];

  const combined = [...rules, ...BASELINE_INTERACTIONS];
  const seen = new Set<string>();
  const hits: InteractionMatch[] = [];

  for (const rule of combined) {
    const a = rule.ingredientA.trim().toLowerCase();
    const b = rule.ingredientB.trim().toLowerCase();
    if (!a || !b || a === b) continue;

    let matchAIndex = -1;
    let matchBIndex = -1;
    for (let idx = 0; idx < cleanNames.length; idx++) {
      if (matchAIndex === -1 && cleanNames[idx].includes(a)) {
        matchAIndex = idx;
      } else if (matchBIndex === -1 && cleanNames[idx].includes(b)) {
        matchBIndex = idx;
      }
    }
    if (matchAIndex === -1 || matchBIndex === -1) {
      // Check reverse index order in case drug list ordered B before A and same line matched both substrings
      matchAIndex = -1;
      matchBIndex = -1;
      for (let idx = cleanNames.length - 1; idx >= 0; idx--) {
        if (matchAIndex === -1 && cleanNames[idx].includes(a)) {
          matchAIndex = idx;
        } else if (matchBIndex === -1 && cleanNames[idx].includes(b)) {
          matchBIndex = idx;
        }
      }
    }

    if (matchAIndex !== -1 && matchBIndex !== -1 && matchAIndex !== matchBIndex) {
      const [k1, k2] = normalizePair(a, b);
      const key = `${k1}::${k2}`;
      if (!seen.has(key)) {
        seen.add(key);
        hits.push(rule);
      }
    }
  }

  return hits;
}

/** Resolves the retail/hospital Inventory Branch linked to a Hospital (falling back to the tenant's active Branch). */
export async function resolveHospitalBranchId(tenantId: string, hospitalId: string): Promise<string> {
  const hospital = await db.hospital.findFirst({
    where: { id: hospitalId, tenantId },
    select: { id: true, name: true, branchId: true },
  });
  if (!hospital) throw new UserError("Hospital not found.");
  if (hospital.branchId) return hospital.branchId;

  const fallbackBranch = await db.branch.findFirst({
    where: { tenantId, active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!fallbackBranch) {
    throw new UserError(`No inventory branch linked to ${hospital.name}. Link a branch in Admin first.`);
  }
  return fallbackBranch.id;
}

export async function listDrugInteractionRules(ctx: HmsCtx) {
  authorizeHms(ctx, "hms.pharmacy.view");
  return db.drugInteractionRule.findMany({
    where: { tenantId: ctx.tenantId },
    orderBy: [{ active: "desc" }, { severity: "asc" }, { ingredientA: "asc" }],
  });
}

export async function upsertDrugInteractionRule(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.pharmacy.dispense", { write: true });
  const i = upsertInteractionRuleSchema.parse(raw);
  const [ingredientA, ingredientB] = normalizePair(i.ingredientA, i.ingredientB);
  if (ingredientA === ingredientB) {
    throw new UserError("Ingredient A and Ingredient B must be different.");
  }

  const rule = await db.drugInteractionRule.upsert({
    where: {
      tenantId_ingredientA_ingredientB: {
        tenantId: ctx.tenantId,
        ingredientA,
        ingredientB,
      },
    },
    update: {
      severity: i.severity,
      description: i.description,
      management: i.management ?? null,
      active: i.active,
    },
    create: {
      tenantId: ctx.tenantId,
      ingredientA,
      ingredientB,
      severity: i.severity,
      description: i.description,
      management: i.management ?? null,
      active: i.active,
    },
  });

  await writeAudit(db, {
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: "hms.pharmacy.interaction_rule_upsert",
    entity: "DrugInteractionRule",
    entityId: rule.id,
    ip: ctx.ip,
    after: { ingredientA, ingredientB, severity: i.severity, active: i.active },
  });

  return rule;
}

export async function getHospitalPharmacyOverview(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.pharmacy.view");

  const isOrgAdmin = ctx.hmsPerms.has("hms.org.manage") || (ctx.realRole === "Owner" && ctx.role === "Owner");
  const scopedIds = isOrgAdmin
    ? []
    : (
        await db.userHospitalAccess.findMany({
          where: { tenantId: ctx.tenantId, userId: ctx.userId, active: true },
          select: { hospitalId: true },
        })
      ).map((x) => x.hospitalId);

  const hospitals = await db.hospital.findMany({
    where: {
      tenantId: ctx.tenantId,
      active: true,
      ...(scopedIds.length > 0 ? { id: { in: scopedIds } } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, branchId: true },
  });

  const activeHospitalId = hospitalId ?? hospitals[0]?.id;
  if (!activeHospitalId) {
    return {
      hospitals,
      activeHospitalId: null,
      branchId: null,
      queue: [],
      medicines: [],
      rules: [],
      recentDispenses: [],
      controlledLogs: [],
    };
  }

  const branchId = await resolveHospitalBranchId(ctx.tenantId, activeHospitalId).catch(() => null);
  const today = todayISO();

  const [queueRaw, rules, recentDispenses, controlledLogs, batches, medicines] = await Promise.all([
    db.prescriptionOrder.findMany({
      where: {
        tenantId: ctx.tenantId,
        hospitalId: activeHospitalId,
        status: { in: ["signed", "sent_to_pharmacy", "partially_dispensed"] },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
      include: {
        patient: {
          select: {
            id: true,
            uhid: true,
            fullName: true,
            allergies: { where: { active: true }, select: { allergenName: true, severity: true } },
          },
        },
        doctor: {
          select: {
            id: true,
            fullName: true,
            registrationNo: true,
            legacyDoctorId: true,
          },
        },
        lines: {
          include: {
            medicine: {
              select: {
                id: true,
                name: true,
                generic: true,
                strength: true,
                barcode: true,
                schedule: true,
                packSize: true,
                packUnit: true,
                looseUnit: true,
                allowLoose: true,
                mrpPaise: true,
              },
            },
          },
        },
      },
    }),
    db.drugInteractionRule.findMany({
      where: { tenantId: ctx.tenantId, active: true },
      orderBy: { ingredientA: "asc" },
    }),
    db.hospitalPharmacyDispense.findMany({
      where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
      orderBy: { dispensedAt: "desc" },
      take: 40,
      include: {
        patient: { select: { uhid: true, fullName: true } },
        prescription: { select: { rxNo: true } },
      },
    }),
    ctx.hmsPerms.has("hms.pharmacy.controlled")
      ? db.controlledMedicineLog.findMany({
          where: { tenantId: ctx.tenantId, hospitalId: activeHospitalId },
          orderBy: { at: "desc" },
          take: 50,
          include: { patient: { select: { uhid: true, fullName: true } } },
        })
      : Promise.resolve([]),
    branchId
      ? db.batch.findMany({
          where: { tenantId: ctx.tenantId, branchId, status: "ok", qtyAvailable: { gt: 0 } },
          orderBy: { expiryDate: "asc" },
          select: {
            id: true,
            medicineId: true,
            batchNo: true,
            expiryDate: true,
            qtyAvailable: true,
            qtyQuarantined: true,
            mrpPaise: true,
            status: true,
          },
        })
      : Promise.resolve([]),
    db.medicine.findMany({
      where: { tenantId: ctx.tenantId, active: true },
      orderBy: { name: "asc" },
      take: 200,
      select: {
        id: true,
        name: true,
        generic: true,
        strength: true,
        barcode: true,
        schedule: true,
        packSize: true,
        packUnit: true,
        looseUnit: true,
        allowLoose: true,
        mrpPaise: true,
      },
    }),
  ]);

  const sellableBatches = batches.filter((b) => isSellable(b, today));
  const batchesByMed = new Map<string, typeof sellableBatches>();
  for (const b of sellableBatches) {
    const arr = batchesByMed.get(b.medicineId) ?? [];
    arr.push(b);
    batchesByMed.set(b.medicineId, arr);
  }

  const queue = queueRaw.map((rx) => {
    const allergyWarnings = detectAllergyConflicts(rx.patient.allergies, rx.lines);
    const drugTokens = rx.lines.flatMap((l) => [l.medicineName, l.genericName ?? "", l.medicine?.generic ?? ""]);
    const interactions = checkDrugInteractions(rules, drugTokens);
    const hasControlled = rx.lines.some((l) => isH1(l.medicine?.schedule));

    const enrichedLines = rx.lines.map((line) => {
      const medBatches = line.medicineId ? batchesByMed.get(line.medicineId) ?? [] : [];
      const stockUnitsAvailable = medBatches.reduce((sum, b) => sum + b.qtyAvailable, 0);
      return {
        ...line,
        suggestedBatch: medBatches[0]
          ? {
              id: medBatches[0].id,
              batchNo: medBatches[0].batchNo,
              expiryDate: medBatches[0].expiryDate.toISOString().slice(0, 10),
              qtyAvailable: medBatches[0].qtyAvailable,
            }
          : null,
        stockUnitsAvailable,
      };
    });

    return {
      ...rx,
      lines: enrichedLines,
      allergyWarnings,
      interactions,
      hasControlled,
    };
  });

  return {
    hospitals,
    activeHospitalId,
    branchId,
    queue,
    medicines,
    rules,
    recentDispenses,
    controlledLogs,
  };
}

/**
 * Dispenses a signed HMS PrescriptionOrder through existing Retail Pharmacy FEFO & commitSale()
 * engine, updating PrescriptionLine.dispensedQty, PrescriptionOrder.status, and immutable H1/X/NDPS logs.
 */
export async function dispenseHospitalPrescription(hmsCtx: HmsCtx, pharmacyCtx: Ctx, raw: unknown) {
  const input = dispensePrescriptionSchema.parse(raw);

  await authorizeHospitalScope(db, hmsCtx, {
    perm: "hms.pharmacy.dispense",
    hospitalId: input.hospitalId,
    write: true,
  });

  const rx = await db.prescriptionOrder.findFirst({
    where: {
      id: input.prescriptionId,
      tenantId: hmsCtx.tenantId,
      hospitalId: input.hospitalId,
    },
    include: {
      patient: {
        select: {
          id: true,
          uhid: true,
          fullName: true,
          phone: true,
          allergies: { where: { active: true }, select: { allergenName: true, severity: true } },
        },
      },
      doctor: {
        select: {
          id: true,
          fullName: true,
          registrationNo: true,
          legacyDoctorId: true,
        },
      },
      lines: {
        include: {
          medicine: true,
        },
      },
    },
  });

  if (!rx) throw new UserError("Prescription order not found for this hospital.");
  if (!rx.isSigned || !["signed", "sent_to_pharmacy", "partially_dispensed"].includes(rx.status)) {
    throw new UserError(`Prescription ${rx.rxNo} must be signed and open for dispensing (current: ${rx.status}).`);
  }

  const branchId = await resolveHospitalBranchId(hmsCtx.tenantId, input.hospitalId);
  const branchCtx: Ctx = { ...pharmacyCtx, branchId };
  const today = todayISO();

  const rxLineById = new Map(rx.lines.map((l) => [l.id, l]));
  const requestedMeds: {
    rxLine: (typeof rx.lines)[number];
    medicineId: string;
    medicine: NonNullable<(typeof rx.lines)[number]["medicine"]>;
    qty: number;
    unit: "pack" | "loose";
    explicitBatchId?: string;
  }[] = [];

  for (const item of input.lines) {
    const rxLine = rxLineById.get(item.prescriptionLineId);
    if (!rxLine) throw new UserError("One or more selected prescription lines do not belong to this Rx.");
    const remaining = rxLine.quantity - rxLine.dispensedQty;
    if (remaining <= 0) throw new UserError(`${rxLine.medicineName} is already fully dispensed.`);
    if (item.qty > remaining) {
      throw new UserError(`Cannot dispense ${item.qty} of ${rxLine.medicineName}; only ${remaining} remaining.`);
    }

    const medId = item.medicineId ?? rxLine.medicineId;
    if (!medId) {
      throw new UserError(`${rxLine.medicineName} is not linked to a pharmacy catalogue SKU. Map a SKU before dispensing.`);
    }
    const med =
      rxLine.medicine && rxLine.medicine.id === medId
        ? rxLine.medicine
        : await db.medicine.findFirst({ where: { id: medId, tenantId: hmsCtx.tenantId, active: true } });
    if (!med) throw new UserError(`Catalogue medicine not found for ${rxLine.medicineName}.`);

    const canLoose = med.allowLoose && med.packSize > 1;
    const unit: "pack" | "loose" = item.unit ?? (canLoose ? "loose" : "pack");
    if (unit === "loose" && !canLoose) {
      throw new UserError(`${med.name} cannot be sold loose; select unit "pack".`);
    }

    requestedMeds.push({
      rxLine,
      medicineId: med.id,
      medicine: med,
      qty: item.qty,
      unit,
      explicitBatchId: item.batchId,
    });
  }

  // Safety checks: active allergies + drug-drug interaction rules
  const allergyAlerts = detectAllergyConflicts(
    rx.patient.allergies,
    requestedMeds.map((m) => ({ medicineName: m.medicine.name, genericName: m.medicine.generic })),
  );
  const tenantRules = await db.drugInteractionRule.findMany({
    where: { tenantId: hmsCtx.tenantId, active: true },
  });
  const interactionAlerts = checkDrugInteractions(
    tenantRules,
    requestedMeds.flatMap((m) => [m.medicine.name, m.medicine.generic, m.medicine.composition ?? ""]),
  );

  const blockingInteractions = interactionAlerts.filter((x) => x.severity === "contraindicated");
  if (blockingInteractions.length > 0 && !input.allergyOverrideNote?.trim()) {
    throw new UserError(
      `Contraindicated drug interaction (${blockingInteractions[0].ingredientA} + ${blockingInteractions[0].ingredientB}): enter clinical override justification to proceed.`,
    );
  }
  if (allergyAlerts.length > 0 && !input.allergyOverrideNote?.trim()) {
    throw new UserError(`${allergyAlerts[0]} Enter an allergy override note after consulting the prescriber.`);
  }

  // Controlled medicine gate (Schedule H1 / X / NDPS)
  const controlledLines = requestedMeds.filter((m) => isH1(m.medicine.schedule));
  if (controlledLines.length > 0) {
    authorizeHms(hmsCtx, "hms.pharmacy.controlled", { write: true });
    if (!input.witnessName?.trim()) {
      throw new UserError(
        `Controlled medicine (${controlledLines.map((c) => `${c.medicine.name} [${c.medicine.schedule}]`).join(", ")}) requires a second-person witness name.`,
      );
    }
    if (!rx.doctor.registrationNo?.trim()) {
      throw new UserError("Doctor NMC/State registration number is mandatory for Schedule H1/X/NDPS dispenses.");
    }
  }

  // Allocate batches FEFO unless explicit batch was barcode-scanned
  const medIds = [...new Set(requestedMeds.map((m) => m.medicineId))];
  const availableBatches = await db.batch.findMany({
    where: {
      tenantId: hmsCtx.tenantId,
      branchId,
      medicineId: { in: medIds },
      status: "ok",
      qtyAvailable: { gt: 0 },
    },
    orderBy: { expiryDate: "asc" },
  });

  const usedUnits: Record<string, number> = {};
  const saleLines: {
    medicineId: string;
    batchId: string;
    qty: number;
    unit: "pack" | "loose";
    rxLineId: string;
    medicine: (typeof requestedMeds)[number]["medicine"];
    batchNo: string;
  }[] = [];

  for (const reqLine of requestedMeds) {
    if (reqLine.explicitBatchId) {
      const b = availableBatches.find((x) => x.id === reqLine.explicitBatchId && x.medicineId === reqLine.medicineId);
      if (!b || !isSellable(b, today)) {
        throw new UserError(`Selected batch for ${reqLine.medicine.name} is unavailable or expired.`);
      }
      const stockNeeded = reqLine.unit === "pack" ? reqLine.qty * reqLine.medicine.packSize : reqLine.qty;
      const alreadyUsed = usedUnits[b.id] ?? 0;
      if (b.qtyAvailable - alreadyUsed < stockNeeded) {
        throw new UserError(`Insufficient quantity in selected batch ${b.batchNo} for ${reqLine.medicine.name}.`);
      }
      usedUnits[b.id] = alreadyUsed + stockNeeded;
      saleLines.push({
        medicineId: reqLine.medicineId,
        batchId: b.id,
        qty: reqLine.qty,
        unit: reqLine.unit,
        rxLineId: reqLine.rxLine.id,
        medicine: reqLine.medicine,
        batchNo: b.batchNo,
      });
    } else {
      const per = reqLine.unit === "pack" ? reqLine.medicine.packSize : 1;
      const picked = allocateUnits(availableBatches, reqLine.medicineId, reqLine.qty, per, today, usedUnits);
      const totalAllocated = picked.reduce((sum, p) => sum + p.qty, 0);
      if (totalAllocated < reqLine.qty) {
        throw new UserError(
          `Insufficient sellable FEFO stock in branch for ${reqLine.medicine.name} (needed ${reqLine.qty}, available ${totalAllocated}).`,
        );
      }
      for (const p of picked) {
        usedUnits[p.batch.id] = (usedUnits[p.batch.id] ?? 0) + (reqLine.unit === "pack" ? p.qty * per : p.qty);
        saleLines.push({
          medicineId: reqLine.medicineId,
          batchId: p.batch.id,
          qty: p.qty,
          unit: reqLine.unit,
          rxLineId: reqLine.rxLine.id,
          medicine: reqLine.medicine,
          batchNo: p.batch.batchNo,
        });
      }
    }
  }

  // Link patient phone -> retail Customer if a matching customer record exists (optional)
  const retailCustomer = rx.patient.phone
    ? await db.customer.findFirst({
        where: { tenantId: hmsCtx.tenantId, phone: rx.patient.phone, erasedAt: null },
        select: { id: true },
      })
    : null;

  // Execute existing Medoro Pharmacy commitSale() for atomic stock decrement, GST invoice, voucher & H1 register
  const saleResult = await commitSale(
    branchCtx,
    {
      idempotencyKey: input.idempotencyKey,
      lines: saleLines.map((l) => ({
        medicineId: l.medicineId,
        batchId: l.batchId,
        qty: l.qty,
        unit: l.unit,
      })),
      customerId: retailCustomer?.id ?? null,
      discountPct: input.discountPct,
      pay: input.pay,
      prescriber: `Dr. ${rx.doctor.fullName} (Reg ${rx.doctor.registrationNo})`,
      rxNo: rx.rxNo,
      prescriberReg: rx.doctor.registrationNo,
      patientName: `${rx.patient.fullName} (${rx.patient.uhid})`,
      doctorId: rx.doctor.legacyDoctorId ?? null,
    },
    { note: `HMS Rx ${rx.rxNo}${input.counselingNotes ? ` · ${input.counselingNotes}` : ""}` },
  );

  // Record HMS Pharmacy Dispense link, update Rx progress & append ControlledMedicineLog
  return db.$transaction(async (tx) => {
    const existingDispense = await tx.hospitalPharmacyDispense.findFirst({
      where: { tenantId: hmsCtx.tenantId, saleId: saleResult.saleId },
    });
    if (existingDispense) {
      return { dispense: existingDispense, sale: saleResult, interactionAlerts, allergyAlerts };
    }

    const year = today.slice(0, 4);
    const seq = await nextSeq(tx, hmsCtx.tenantId, `HPH:${year}`);
    const dispenseNo = `HPH-${year}-${pad(seq, 6)}`;

    const lineIncrements = new Map<string, number>();
    for (const reqLine of requestedMeds) {
      lineIncrements.set(reqLine.rxLine.id, (lineIncrements.get(reqLine.rxLine.id) ?? 0) + reqLine.qty);
    }

    for (const [lineId, inc] of lineIncrements) {
      await tx.prescriptionLine.update({
        where: { id: lineId },
        data: { dispensedQty: { increment: inc } },
      });
    }

    const updatedLines = await tx.prescriptionLine.findMany({
      where: { prescriptionId: rx.id, tenantId: hmsCtx.tenantId },
      select: { quantity: true, dispensedQty: true },
    });
    const allDone = updatedLines.every((l) => l.dispensedQty >= l.quantity);
    const nextStatus = allDone ? "dispensed" : "partially_dispensed";

    await tx.prescriptionOrder.update({
      where: { id: rx.id },
      data: { status: nextStatus },
    });

    const interactionStrings = interactionAlerts.map(
      (i) => `[${i.severity.toUpperCase()}] ${i.ingredientA} + ${i.ingredientB}: ${i.description}`,
    );

    const dispense = await tx.hospitalPharmacyDispense.create({
      data: {
        tenantId: hmsCtx.tenantId,
        hospitalId: input.hospitalId,
        branchId,
        prescriptionId: rx.id,
        patientId: rx.patient.id,
        saleId: saleResult.saleId,
        dispenseNo,
        invoiceNo: saleResult.invoiceNo,
        totalPaise: BigInt(saleResult.total),
        barcodeVerified: input.barcodeVerified,
        allergyOverrideNote: input.allergyOverrideNote?.trim() || null,
        interactionWarnings: interactionStrings,
        counselingNotes: input.counselingNotes?.trim() || null,
        status: allDone ? "completed" : "partial",
        dispensedBy: hmsCtx.userId,
        dispensedByName: hmsCtx.userName,
      },
    });

    for (const l of saleLines) {
      if (isH1(l.medicine.schedule)) {
        await tx.controlledMedicineLog.create({
          data: {
            tenantId: hmsCtx.tenantId,
            hospitalId: input.hospitalId,
            patientId: rx.patient.id,
            saleId: saleResult.saleId,
            invoiceNo: saleResult.invoiceNo,
            medicineId: l.medicineId,
            medicineName: l.medicine.name,
            schedule: l.medicine.schedule!,
            batchNo: l.batchNo,
            qty: l.qty,
            prescriberReg: rx.doctor.registrationNo,
            pharmacistId: hmsCtx.userId,
            pharmacist: hmsCtx.userName,
            witnessName: input.witnessName?.trim() || null,
          },
        });
      }
    }

    await logPatientAccess(tx, {
      tenantId: hmsCtx.tenantId,
      hospitalId: input.hospitalId,
      patientId: rx.patient.id,
      userId: hmsCtx.userId,
      userName: hmsCtx.userName,
      accessType: "dispense",
      resource: "HospitalPharmacyDispense",
      resourceId: dispense.id,
      reason: `Dispensed Rx ${rx.rxNo} -> ${saleResult.invoiceNo}`,
      ip: hmsCtx.ip,
    });

    await writeAudit(tx, {
      tenantId: hmsCtx.tenantId,
      userId: hmsCtx.userId,
      action: "hms.pharmacy.dispense",
      entity: "HospitalPharmacyDispense",
      entityId: dispense.id,
      ip: hmsCtx.ip,
      after: {
        dispenseNo,
        invoiceNo: saleResult.invoiceNo,
        rxNo: rx.rxNo,
        status: dispense.status,
        controlledCount: controlledLines.length,
      },
    });

    return { dispense, sale: saleResult, interactionAlerts, allergyAlerts };
  });
}
