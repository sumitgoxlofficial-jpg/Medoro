import { z } from "zod";
import { zId } from "@/lib/id";
import { db } from "@/server/db";
import { authorizeHms, authorizeHospitalScope, logPatientAccess, type HmsCtx } from "../context";
import { classifyGrievanceSuggestion } from "../operations/service";

export const AI_CLINICAL_DISCLAIMER =
  "AI ASSISTANCE DRAFT ONLY — AI cannot diagnose, prescribe, approve surgery, release laboratory reports, or make discharge decisions. Requires authorized human review.";

export const aiAssistRequestSchema = z.object({
  hospitalId: zId().optional().nullable(),
  patientId: zId().optional().nullable(),
  capability: z.enum([
    "clinical_summary",
    "soap_draft",
    "grievance_triage",
    "opd_wait_forecast",
    "stock_forecast",
    "bed_forecast",
    "voice_structure",
  ]),
  providerPreference: z.enum(["auto", "local_heuristic", "ollama_local", "cloud_gateway"]).default("auto"),
  inputText: z.string().trim().max(4000).optional().default(""),
  language: z.string().trim().max(24).optional().default("en"),
});

export type AiAssistResponse = {
  logId: string;
  isDraft: true;
  clinicalDisclaimer: string;
  provider: string;
  modelName: string;
  capability: string;
  draftText: string;
  structuredData: Record<string, unknown>;
};

async function tryLocalOllama(prompt: string): Promise<{ text: string; model: string } | null> {
  const endpoint = process.env.MEDORO_LOCAL_AI_URL?.trim();
  if (!endpoint) return null;
  try {
    const model = process.env.MEDORO_LOCAL_AI_MODEL?.trim() || "llama3.1:8b";
    const res = await fetch(`${endpoint.replace(/\/$/, "")}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, stream: false }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    return data.response ? { text: data.response, model } : null;
  } catch {
    return null;
  }
}

/**
 * Predicts OPD waiting time (minutes) strictly from real waiting queue depth and active doctors.
 */
export function predictOpdWaitMinutes(waitingCount: number, activeDoctors: number, avgSlotMinutes = 12): number {
  if (waitingCount <= 0) return 0;
  const slots = Math.max(1, activeDoctors);
  return Math.round((waitingCount / slots) * avgSlotMinutes);
}

/**
 * Runs an ABAC-enforced AI orchestration request with local/cloud abstraction and deterministic safety fallback.
 */
export async function runHmsAiAssist(ctx: HmsCtx, raw: unknown): Promise<AiAssistResponse> {
  authorizeHms(ctx, "hms.ai.use");
  const i = aiAssistRequestSchema.parse(raw);

  let patientContextSummary = "";
  const structuredData: Record<string, unknown> = {};

  // Strict ABAC patient-level RAG gate: never retrieve patient chart unless authorized for that hospital & patient
  if (i.patientId) {
    if (!i.hospitalId) {
      throw new Error("hospitalId is required when querying patient-specific AI RAG context.");
    }
    await authorizeHospitalScope(db, ctx, {
      perm: "hms.patient.view",
      hospitalId: i.hospitalId,
      patientId: i.patientId,
      write: false,
    });

    const pat = await db.patient.findFirstOrThrow({
      where: { id: i.patientId, tenantId: ctx.tenantId },
      include: {
        allergies: { where: { active: true }, select: { allergenName: true, severity: true } },
        medicalHistories: { orderBy: { recordedAt: "desc" }, take: 5, select: { entryType: true, title: true } },
        prescriptions: {
          orderBy: { createdAt: "desc" },
          take: 3,
          include: { lines: { select: { medicineName: true, dosage: true, frequency: true } } },
        },
        labResults: {
          orderBy: { enteredAt: "desc" },
          take: 3,
          include: { items: { select: { parameterName: true, valueNumeric: true, valueText: true, unit: true, flag: true } } },
        },
      },
    });

    await logPatientAccess(db, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: pat.id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "ai_assist",
      resource: "patient_chart",
      resourceId: pat.id,
      reason: `AI ${i.capability} draft generation`,
      ip: ctx.ip,
    });

    const allergyTxt = pat.allergies.length > 0 ? pat.allergies.map((a) => `${a.allergenName} (${a.severity})`).join(", ") : "None recorded";
    const historyTxt = pat.medicalHistories.map((h) => `[${h.entryType}] ${h.title}`).join("; ") || "None";
    const rxTxt =
      pat.prescriptions
        .flatMap((p) => p.lines.map((l) => `${l.medicineName} ${l.dosage} ${l.frequency}`))
        .join("; ") || "None";
    const labTxt =
      pat.labResults
        .flatMap((r) => r.items.map((it) => `${it.parameterName}: ${it.valueNumeric ?? it.valueText ?? ""} ${it.unit ?? ""} [${it.flag}]`))
        .join("; ") || "None";

    patientContextSummary = `Patient ${pat.fullName} (${pat.uhid}, ${pat.gender}, Blood ${pat.bloodGroup}). Allergies: ${allergyTxt}. History: ${historyTxt}. Recent Meds: ${rxTxt}. Recent Labs: ${labTxt}.`;
    structuredData.patientUhid = pat.uhid;
    structuredData.allergiesCount = pat.allergies.length;
  }

  // Build deterministic draft output grounded in live DB context
  let draftText = "";
  if (i.capability === "clinical_summary") {
    draftText = patientContextSummary
      ? `DRAFT CLINICAL SUMMARY (${i.language.toUpperCase()}):\n${patientContextSummary}\nClinical Focus: ${i.inputText || "Routine chart overview for clinician review."}`
      : "Select a patient UHID to generate an ABAC-verified clinical summary draft.";
  } else if (i.capability === "soap_draft" || i.capability === "voice_structure") {
    const rawDictation = i.inputText || "Patient presents for evaluation.";
    draftText = `DRAFT SOAP STRUCTURE (Clinician Signature Required):\nS (Subjective): ${rawDictation}\nO (Objective): ${patientContextSummary || "Record vitals & examination findings."}\nA (Assessment Draft): Correlate symptoms with clinical exam & labs.\nP (Plan Draft): Review orders, verify allergies, obtain physician sign-off.`;
  } else if (i.capability === "grievance_triage") {
    const suggestedDept = classifyGrievanceSuggestion("general", i.inputText);
    structuredData.suggestedDepartment = suggestedDept;
    draftText = `Suggested Department Routing: ${suggestedDept}. Severity review recommended for SLA compliance.`;
  } else if (i.capability === "opd_wait_forecast") {
    const [waiting, docs] = await Promise.all([
      db.opdQueueToken.count({
        where: { tenantId: ctx.tenantId, ...(i.hospitalId ? { hospitalId: i.hospitalId } : {}), status: "waiting" },
      }),
      db.doctorProfile.count({
        where: { tenantId: ctx.tenantId, ...(i.hospitalId ? { primaryHospitalId: i.hospitalId } : {}), status: "active" },
      }),
    ]);
    const predictedMinutes = predictOpdWaitMinutes(waiting, docs);
    structuredData.waitingTokens = waiting;
    structuredData.activeDoctors = docs;
    structuredData.predictedWaitMinutes = predictedMinutes;
    draftText = `Live OPD Queue Forecast: ${waiting} waiting tokens across ${docs} active doctors. Estimated average wait time: ~${predictedMinutes} minutes.`;
  } else if (i.capability === "bed_forecast") {
    const beds = await db.hospitalBed.findMany({
      where: { tenantId: ctx.tenantId, ...(i.hospitalId ? { hospitalId: i.hospitalId } : {}), active: true },
      select: { status: true },
    });
    const total = beds.length;
    const occupied = beds.filter((b) => b.status === "occupied").length;
    const plannedDischarges = await db.ipdAdmission.count({
      where: { tenantId: ctx.tenantId, ...(i.hospitalId ? { hospitalId: i.hospitalId } : {}), status: "discharge_planned" },
    });
    const projectedOccupied = Math.max(0, occupied - plannedDischarges);
    structuredData.totalBeds = total;
    structuredData.currentOccupied = occupied;
    structuredData.plannedDischarges = plannedDischarges;
    structuredData.projectedOccupied = projectedOccupied;
    draftText = `Bed Occupancy Forecast: ${occupied}/${total} beds occupied today; ${plannedDischarges} discharge(s) planned -> projected occupancy ${projectedOccupied}/${total}.`;
  } else if (i.capability === "stock_forecast") {
    const lowItems = await db.hospitalStoreStock.findMany({
      where: { tenantId: ctx.tenantId },
      select: { qtyOnHand: true, item: { select: { name: true, reorderLevel: true } } },
      take: 100,
    });
    const alerts = lowItems.filter((s) => s.qtyOnHand <= s.item.reorderLevel).map((s) => `${s.item.name} (${s.qtyOnHand}/${s.item.reorderLevel})`);
    structuredData.lowStockItems = alerts;
    draftText = alerts.length > 0 ? `Inventory Replenishment Forecast: ${alerts.length} item(s) at/below reorder threshold: ${alerts.slice(0, 8).join(", ")}.` : "Inventory Forecast: All tracked non-pharma items are above reorder thresholds.";
  }

  let provider = "local_heuristic";
  let modelName = "medoro-clinical-rules-v1";
  if (i.providerPreference === "auto" || i.providerPreference === "ollama_local") {
    const ollama = await tryLocalOllama(`${AI_CLINICAL_DISCLAIMER}\n\n${draftText}\n\nRespond concisely as a clinical/hospital workflow assistant draft.`);
    if (ollama) {
      provider = "ollama_local";
      modelName = ollama.model;
      draftText = ollama.text;
    }
  }

  const log = await db.aiAssistanceLog.create({
    data: {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId ?? null,
      patientId: i.patientId ?? null,
      userId: ctx.userId,
      userName: ctx.userName,
      capability: i.capability,
      provider,
      modelName,
      promptSummary: (i.inputText || i.capability).slice(0, 300),
      draftOutput: draftText,
      isDraft: true,
    },
  });

  return {
    logId: log.id,
    isDraft: true,
    clinicalDisclaimer: AI_CLINICAL_DISCLAIMER,
    provider,
    modelName,
    capability: i.capability,
    draftText,
    structuredData,
  };
}

export async function listAiAssistanceLogs(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.ai.use");
  return db.aiAssistanceLog.findMany({
    where: { tenantId: ctx.tenantId, ...(hospitalId ? { hospitalId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
}
