import { z } from "zod";
import {
  createAndAcceptProposal,
  distributeCaseToHospital,
  getStore,
  getTenantDashboardBundle,
  recordInvoiceCollectionAndEvaluateCommission,
  submitHospitalQuotation,
  submitPatientEnquiryCase,
  uploadCaseDocumentWithOcr,
  verifyHospitalPartner,
  writeGcAudit,
} from "@/domain/globalcare/store";
import { executeGlobalCareAiAgent } from "@/domain/globalcare/ai-orchestrator";
import { assertGcPermission, assertGcTenant } from "@/domain/globalcare/tenant-guard";
import { jsonGc, withGcApi } from "../_lib";

const EnquirySchema = z.object({
  action: z.literal("submit_enquiry"),
  tenantId: z.string().default("tenant-medoro-direct"),
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  countryCode: z.string().min(2),
  preferredLanguage: z.string().optional(),
  preferredCurrency: z.string().optional(),
  specialtySlug: z.string().min(2),
  procedureRequested: z.string().min(2),
  cityPreference: z.string().optional(),
  budgetTier: z.enum(["economy", "standard", "premium", "custom"]).optional(),
  clinicalHistory: z.string().optional(),
  hospitalShareConsent: z.boolean(),
  marketingConsent: z.boolean().optional(),
  utmCampaign: z.string().optional(),
  referralSlug: z.string().optional(),
});

export async function GET(req: Request) {
  return withGcApi(
    req,
    async (ctx) => {
      if (!ctx) return jsonGc({ error: "Sign in to a GlobalCare portal role first" }, 401);
      const bundle = getTenantDashboardBundle(ctx);
      return jsonGc(bundle);
    },
    { requireAuth: true },
  );
}

export async function POST(req: Request) {
  return withGcApi(
    req,
    async (ctx) => {
      const body = (await req.json()) as Record<string, unknown>;
      const action = String(body.action ?? "");
      const store = getStore();

      // Guest / public patient enquiry allowed without prior session (collects consent)
      if (action === "submit_enquiry") {
        const parsed = EnquirySchema.parse(body);
        const result = await submitPatientEnquiryCase({
          ...parsed,
          actorContext: ctx ?? undefined,
        });
        return jsonGc({ ok: true, ...result }, 201);
      }

      if (!ctx) {
        return jsonGc({ error: "Authentication required for GlobalCare operational action" }, 401);
      }

      switch (action) {
        case "upload_doc": {
          const schema = z.object({
            caseId: z.string().min(1),
            fileName: z.string().min(2),
            mimeType: z.string().default("application/pdf"),
            bytesSize: z.number().int().positive().default(180000),
            rawText: z.string().optional(),
            docCategory: z.string().optional(),
          });
          const data = schema.parse(body);
          const out = await uploadCaseDocumentWithOcr(ctx, data, store);
          return jsonGc({ ok: true, ...out }, 201);
        }

        case "verify_hospital": {
          const schema = z.object({
            hospitalId: z.string().min(1),
            nextStatus: z.enum(["pending_submission", "under_review", "verified", "rejected"]),
            accreditationBody: z.string().optional(),
            accreditationRef: z.string().optional(),
            notes: z.string().optional(),
          });
          const data = schema.parse(body);
          const hospital = verifyHospitalPartner(ctx, data, store);
          return jsonGc({ ok: true, hospital });
        }

        case "distribute_case": {
          const schema = z.object({
            caseId: z.string().min(1),
            hospitalId: z.string().min(1),
          });
          const data = schema.parse(body);
          const updatedCase = distributeCaseToHospital(ctx, data, store);
          return jsonGc({ ok: true, medicalCase: updatedCase });
        }

        case "submit_quote": {
          const schema = z.object({
            caseId: z.string().min(1),
            hospitalId: z.string().min(1),
            doctorName: z.string().min(2),
            procedureName: z.string().min(2),
            roomCategory: z.string().default("Private Single Room"),
            currency: z.string().default("USD"),
            consultationMinor: z.number().int().nonnegative(),
            investigationsMinor: z.number().int().nonnegative(),
            procedureMinor: z.number().int().positive(),
            roomIcuMinor: z.number().int().nonnegative(),
            medicinesConsumablesMinor: z.number().int().nonnegative(),
            otherChargesMinor: z.number().int().nonnegative().default(0),
            expectedStayDays: z.number().int().positive(),
            expectedRecoveryDays: z.number().int().nonnegative(),
            inclusions: z.array(z.string()).default(["Specialist consultation", "OT & ward stay"]),
            exclusions: z.array(z.string()).default(["Extended ICU complications"]),
            priceNature: z.enum(["provisional_estimate", "confirmed_hospital_quote"]).default("provisional_estimate"),
            authorizedBy: z.string().min(2),
            notes: z.string().optional(),
          });
          const data = schema.parse(body);
          const quote = await submitHospitalQuotation(ctx, data, store);
          return jsonGc({ ok: true, quote }, 201);
        }

        case "accept_proposal": {
          const schema = z.object({
            caseId: z.string().min(1),
            quotationIds: z.array(z.string()).min(1),
            acceptedQuoteId: z.string().min(1),
            operatorNotes: z.string().default("Branded multi-hospital comparison sent & approved."),
            financeModel: z.enum(["hospital_direct", "coordinated_authorized"]).optional(),
          });
          const data = schema.parse(body);
          const res = createAndAcceptProposal(ctx, data, store);
          return jsonGc({ ok: true, ...res }, 201);
        }

        case "record_payment": {
          const schema = z.object({
            invoiceId: z.string().min(1),
            collectedDeltaMinor: z.number().int().nonnegative(),
            refundDeltaMinor: z.number().int().nonnegative().optional(),
            agentId: z.string().optional(),
          });
          const data = schema.parse(body);
          const res = recordInvoiceCollectionAndEvaluateCommission(ctx, data, store);
          return jsonGc({ ok: true, ...res });
        }

        case "advance_stage": {
          assertGcPermission(ctx, "case:write");
          const schema = z.object({
            caseId: z.string().min(1),
            stageCode: z.string().min(2),
            status: z.enum(["pending", "in_progress", "completed"]),
          });
          const data = schema.parse(body);
          const c = store.cases.find((x) => x.id === data.caseId);
          if (!c) return jsonGc({ error: "Case not found" }, 404);
          assertGcTenant(ctx, c.tenantId, "case");
          const stages = store.journeys.get(c.id) ?? [];
          const target = stages.find((s) => s.stageCode === data.stageCode);
          if (!target) return jsonGc({ error: "Stage not found" }, 404);
          target.status = data.status;
          if (data.status === "completed") {
            target.completedAt = new Date().toISOString();
            c.stage = target.stageCode;
          }
          writeGcAudit(store, {
            tenantId: ctx.tenantId,
            actorId: ctx.userId,
            actorRole: ctx.role,
            action: "JOURNEY_STAGE_UPDATED",
            entity: "GcJourneyStage",
            entityId: c.id,
            detail: { stageCode: data.stageCode, status: data.status },
          });
          return jsonGc({ ok: true, stages });
        }

        case "update_travel_visa": {
          assertGcPermission(ctx, "travel:manage");
          const schema = z.object({
            caseId: z.string().min(1),
            visaStatus: z.enum(["checklist_pending", "invite_issued", "submitted_by_patient", "approved"]).optional(),
            pickupStatus: z.enum(["pending", "assigned", "completed"]).optional(),
            driverName: z.string().optional(),
            hotelName: z.string().optional(),
            interpreterLanguage: z.string().optional(),
          });
          const data = schema.parse(body);
          const tv = store.travelVisas.get(data.caseId);
          if (!tv) return jsonGc({ error: "Travel plan not found" }, 404);
          assertGcTenant(ctx, tv.tenantId, "travel plan");
          if (data.visaStatus) tv.visaStatus = data.visaStatus;
          if (data.pickupStatus) tv.pickupStatus = data.pickupStatus;
          if (data.driverName) tv.driverName = data.driverName;
          if (data.hotelName) tv.hotelName = data.hotelName;
          if (data.interpreterLanguage) tv.interpreterLanguage = data.interpreterLanguage;
          return jsonGc({ ok: true, travelVisa: tv });
        }

        case "update_followup": {
          assertGcPermission(ctx, "recovery:manage");
          const schema = z.object({
            caseId: z.string().min(1),
            painScore: z.number().min(0).max(10).default(2),
            fever: z.boolean().default(false),
            recoveryNotes: z.string().min(2),
          });
          const data = schema.parse(body);
          const fu = store.followUps.find((f) => f.caseId === data.caseId);
          if (!fu) return jsonGc({ error: "Follow-up plan not found" }, 404);
          assertGcTenant(ctx, fu.tenantId, "follow-up plan");
          const ai = await executeGlobalCareAiAgent({
            agentKey: "follow_up",
            tenantId: ctx.tenantId,
            caseId: data.caseId,
            actorUserId: ctx.userId,
            payload: { painScore: data.painScore, fever: data.fever, notes: data.recoveryNotes },
          });
          const triggered = Boolean(ai.output.clinicalEscalationTriggered);
          fu.recoveryNotes = data.recoveryNotes;
          fu.escalatedFlag = triggered;
          fu.checkInStatus = triggered ? "escalated_to_clinician" : "completed";
          return jsonGc({ ok: true, followUp: fu, aiTriage: ai });
        }

        case "run_ai_agent": {
          const agentKey = String(body.agentKey ?? "ops_assistant");
          const enabled = store.aiConfigEnabled.get(`${ctx.tenantId}:${agentKey}`) ?? true;
          if (!enabled) {
            return jsonGc({ error: `AI agent '${agentKey}' is disabled by tenant admin` }, 403);
          }
          const aiRes = await executeGlobalCareAiAgent(
            {
              agentKey,
              tenantId: ctx.tenantId,
              caseId: typeof body.caseId === "string" ? body.caseId : undefined,
              actorUserId: ctx.userId,
              payload: (typeof body.payload === "object" && body.payload !== null ? body.payload : {}) as Record<string, unknown>,
            },
            { hospitals: store.hospitals.filter((h) => h.tenantId === ctx.tenantId) },
          );
          const logRow = {
            id: crypto.randomUUID(),
            tenantId: ctx.tenantId,
            agentKey: aiRes.agentKey,
            agentName: aiRes.agentName,
            caseId: typeof body.caseId === "string" ? body.caseId : undefined,
            providerUsed: aiRes.providerUsed,
            status: aiRes.status,
            escalationReason: aiRes.escalationReason,
            tokensEstimated: aiRes.tokensEstimated,
            output: aiRes.output,
            createdAt: new Date().toISOString(),
          };
          store.aiLogs.unshift(logRow);
          return jsonGc({ ok: true, result: aiRes, log: logRow });
        }

        default:
          return jsonGc({ error: `Unsupported GlobalCare action '${action}'` }, 400);
      }
    },
    { mutate: true },
  );
}
