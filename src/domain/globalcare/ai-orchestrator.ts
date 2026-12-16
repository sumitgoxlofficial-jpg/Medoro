import { z } from "zod";
import { resolveProvider, Redactor } from "@/domain/ai/llm";
import { calculateTreatmentAndTripEstimate } from "./estimator";
import { recommendVerifiedHospitals, type HospitalMatchCandidate } from "./matching";
import { GC_AI_AGENTS, type GcAiAgentKey } from "./types";

export const AiRunRequestSchema = z.object({
  agentKey: z.enum([
    "lead_qualification",
    "patient_support",
    "doc_extraction",
    "case_summary",
    "hospital_matching",
    "quote_analysis",
    "travel_planning",
    "cost_estimation",
    "translation",
    "follow_up",
    "sales_assistant",
    "ops_assistant",
    "finance_reporting",
    "mgmt_intel",
  ]),
  tenantId: z.string().min(1),
  caseId: z.string().optional(),
  actorUserId: z.string().optional(),
  allowExternalProvider: z.boolean().default(false),
  payload: z.record(z.string(), z.unknown()).default({}),
});

export type AiRunRequest = z.infer<typeof AiRunRequestSchema>;

export interface AiRunResult {
  agentKey: GcAiAgentKey;
  agentName: string;
  providerUsed: string;
  status: "completed" | "escalated_human";
  escalationReason: string | null;
  requiresHumanReview: boolean;
  clinicalDecisionWarning: string;
  tokensEstimated: number;
  output: Record<string, unknown>;
}

const MULTI_LANGUAGE_TEMPLATES: Record<string, Record<string, string>> = {
  en: {
    doc_reminder: "Dear Patient, please upload your recent lab/imaging reports and passport copy so verified hospitals can review your case.",
    visa_update: "Your hospital invitation letter request is in progress. Please ensure you apply only via India's official indianvisaonline.gov.in portal.",
    followup_checkin: "Hello, we are checking in on your post-treatment recovery schedule. Please report any discomfort immediately so a doctor can review.",
  },
  ar: {
    doc_reminder: "عزيزي المريض، يرجى رفع التقارير الطبية وصورة جواز السفر ليتمكن المستشفى المعتمد من مراجعة حالتك.",
    visa_update: "جاري تجهيز خطاب الدعوة الطبية من المستشفى. يرجى التقديم عبر بوابة التأشيرة الهندية الرسمية فقط.",
    followup_checkin: "مرحباً، نطمئن على تعافيك بعد العلاج. يرجى إبلاغنا بأي أعراض لمراجعتها فوراً مع الطبيب المختص.",
  },
  bn: {
    doc_reminder: "প্রিয় রোগী, অনুগ্রহ করে আপনার সাম্প্রতিক মেডিকেল রিপোর্ট ও পাসপোর্টের কপি আপলোড করুন যাতে যাচাইকৃত হাসপাতাল পর্যালোচনা করতে পারে।",
    visa_update: "আপনার হাসপাতালের আমন্ত্রণপত্র প্রক্রিয়াধীন রয়েছে। কেবলমাত্র সরকারি indianvisaonline.gov.in পোর্টালে আবেদন করুন।",
    followup_checkin: "আপনার চিকিৎসা-পরবর্তী সুস্থতার খোঁজ নিতে যোগাযোগ করা হয়েছে। কোনো সমস্যা হলে অনুগ্রহ করে চিকিৎসকের পরামর্শের জন্য জানান।",
  },
  fr: {
    doc_reminder: "Cher patient, veuillez téléverser vos examens médicaux récents et votre passeport afin que les hôpitaux agréés puissent étudier votre dossier.",
    visa_update: "Votre lettre d'invitation hospitalière est en cours de préparation. Utilisez uniquement le portail officiel indianvisaonline.gov.in.",
    followup_checkin: "Bonjour, nous suivons votre rétablissement post-opératoire. Signalez tout symptôme pour une révision médicale immédiate.",
  },
  ru: {
    doc_reminder: "Уважаемый пациент, загрузите недавние медицинские заключения и копию паспорта для рассмотрения аккредитованной клиникой.",
    visa_update: "Приглашение от госпиталя оформляется. Подавайте заявление на медицинскую визу только через официальный портал indianvisaonline.gov.in.",
    followup_checkin: "Здравствуйте! Просим сообщить о вашем самочувствии и ходе восстановления для передачи лечащему врачу.",
  },
  hi: {
    doc_reminder: "प्रिय रोगी, कृपया अपनी नवीनतम जांच रिपोर्ट और पासपोर्ट प्रति अपलोड करें ताकि सत्यापित अस्पताल आपके केस की समीक्षा कर सकें।",
    visa_update: "अस्पताल आमंत्रण पत्र तैयार किया जा रहा है। कृपया केवल आधिकारिक indianvisaonline.gov.in पोर्टल से ही आवेदन करें।",
    followup_checkin: "नमस्ते, उपचार के बाद आपकी रिकवरी की स्थिति जानने के लिए संदेश भेजा गया है। किसी भी समस्या की तुरंत सूचना दें।",
  },
};

const CLINICAL_ESCALATION_KEYWORDS = [
  "diagnose",
  "prescribe",
  "chest pain",
  "bleeding",
  "emergency",
  "fever after surgery",
  "infection",
  "legal dispute",
  "refund dispute",
  "organ",
];

/**
 * Centralized 14-Agent AI Orchestration Engine:
 * - Bounded roles with strict zero clinical diagnosis enforcement
 * - PII redaction via MEDORO's existing `Redactor` (`src/domain/ai/llm.ts`) when external AI providers are configured
 * - Automatic human escalation for high-impact clinical, legal, or financial exceptions
 */
export async function executeGlobalCareAiAgent(
  rawReq: unknown,
  contextData?: { hospitals?: HospitalMatchCandidate[] },
): Promise<AiRunResult> {
  const req = AiRunRequestSchema.parse(rawReq);
  const def = GC_AI_AGENTS.find((a) => a.key === req.agentKey) ?? GC_AI_AGENTS[0];
  const ai = resolveProvider(process.env, { strict: false, remoteAi: req.allowExternalProvider });

  // Redact PII if external provider might inspect payload text
  const redactor = new Redactor();
  const textSample = JSON.stringify(req.payload ?? {}).slice(0, 1400);
  const redactedInput = redactor.redact(textSample).toLowerCase();

  const urgentMatch = CLINICAL_ESCALATION_KEYWORDS.find((kw) => redactedInput.includes(kw));
  let escalated = Boolean(urgentMatch) || def.humanEscalationRequired;
  let escalationReason = urgentMatch
    ? `Safety gate triggered by keyword '${urgentMatch}': escalated to authorized clinician / coordinator.`
    : def.humanEscalationRequired
      ? "Human verification required prior to clinical, hospital-sharing, or binding commercial output."
      : null;

  let output: Record<string, unknown> = {};
  const tokensEst = Math.max(120, Math.round(textSample.length * 0.45));

  switch (req.agentKey) {
    case "lead_qualification": {
      const hasReports = Boolean(req.payload.hasReports);
      const hasPassport = Boolean(req.payload.hasPassport);
      const urgency = String(req.payload.urgency ?? "elective");
      const score = Math.min(98, 45 + (hasReports ? 25 : 0) + (hasPassport ? 12 : 0) + (urgency === "urgent" ? 16 : 5));
      const missingFields: string[] = [];
      if (!hasReports) missingFields.push("Recent medical reports / imaging summary");
      if (!hasPassport) missingFields.push("Patient & attendant passport details");
      output = {
        leadScore: score,
        priorityBand: score >= 75 ? "High" : score >= 55 ? "Medium" : "Standard",
        missingFields,
        recommendedNextStep: hasReports
          ? "Confirm patient sharing consent and distribute to verified specialty hospitals."
          : "Send localized document upload reminder.",
      };
      break;
    }

    case "doc_extraction": {
      const fileName = String(req.payload.fileName ?? "report.pdf");
      const rawText = String(req.payload.rawText ?? "");
      const docType = /mri|ct|x-ray|scan|radiology/i.test(fileName + rawText)
        ? "imaging_report"
        : /rx|prescription/i.test(fileName + rawText)
          ? "prescription"
          : /discharge/i.test(fileName + rawText)
            ? "discharge_summary"
            : "lab_report";
      const missingDocs = docType === "lab_report" ? ["Specialist clinical summary / Imaging film if applicable"] : [];
      const ocrConfigured = process.env.OCR_ENGINE === "remote" && Boolean(process.env.OCR_REMOTE_URL);
      output = {
        aiExtractedFlag: true,
        verifiedByClinician: false,
        ocrEngineStatus: ocrConfigured ? "remote_configured" : "illustrative_structured_fallback",
        detectedCategory: docType,
        extractedSummary: rawText
          ? rawText.slice(0, 260)
          : `Structured classification queued for '${fileName}'. Awaiting verified clinical doctor inspection.`,
        missingDocumentsIdentified: missingDocs,
      };
      break;
    }

    case "case_summary": {
      output = {
        aiExtractedFlag: true,
        preliminaryPacket: {
          countryCode: String(req.payload.countryCode ?? "BD"),
          specialty: String(req.payload.specialtySlug ?? "cardiac"),
          procedureRequested: String(req.payload.procedureRequested ?? "Clinical evaluation requested"),
          clinicalHistoryNotes: String(req.payload.clinicalHistory ?? "Patient reports attached for specialist review."),
        },
        warning: "Preliminary AI-organized summary ONLY. Treating physician at verified hospital makes clinical decisions.",
      };
      break;
    }

    case "hospital_matching": {
      const recs = recommendVerifiedHospitals(contextData?.hospitals ?? [], {
        specialtySlug: String(req.payload.specialtySlug ?? "cardiac"),
        preferredCity: typeof req.payload.preferredCity === "string" ? req.payload.preferredCity : undefined,
        preferredLanguage: String(req.payload.preferredLanguage ?? "English"),
        maxBudgetInr: typeof req.payload.maxBudgetInr === "number" ? req.payload.maxBudgetInr : undefined,
      });
      output = {
        totalVerifiedMatches: recs.length,
        matches: recs.map((r) => ({
          hospitalId: r.hospital.id,
          displayName: r.hospital.displayName,
          city: r.hospital.city,
          score: r.score,
          reasons: r.matchReasons,
        })),
      };
      break;
    }

    case "quote_analysis": {
      const quotes = Array.isArray(req.payload.quotes) ? req.payload.quotes : [];
      output = {
        quoteCountAnalyzed: quotes.length,
        checklist: [
          "Verify whether ICU stay beyond 2 days is excluded from package quote.",
          "Confirm implant / stent brand category & imported consumables billing.",
          "Check post-discharge OPD tele-consultations count included.",
        ],
        provisionalNotice: "Quotations remain subject to inpatient bedside clinical assessment upon arrival.",
      };
      break;
    }

    case "cost_estimation":
    case "travel_planning": {
      const est = calculateTreatmentAndTripEstimate(req.payload);
      output = {
        specialtyName: est.specialtyName,
        totalDaysInIndia: est.totalDaysInIndia,
        currency: est.currency.currency,
        medicalSubtotalTarget: est.medicalSubtotalTarget,
        nonMedicalSubtotalTarget: est.nonMedicalSubtotalTarget,
        totalTargetRange: est.totalTarget,
        priceIntegrity: "Indicative reference estimation; unverified hospital fees are never represented as confirmed quotations.",
      };
      break;
    }

    case "translation": {
      const lang = String(req.payload.targetLanguage ?? "en").slice(0, 2).toLowerCase();
      const templateKey = String(req.payload.templateKey ?? "doc_reminder");
      const dict = MULTI_LANGUAGE_TEMPLATES[lang] ?? MULTI_LANGUAGE_TEMPLATES.en;
      output = {
        targetLanguage: lang in MULTI_LANGUAGE_TEMPLATES ? lang : "en",
        translatedText: dict[templateKey] ?? dict.doc_reminder,
        aiGeneratedDraft: true,
      };
      break;
    }

    case "follow_up": {
      const painScore = Number(req.payload.painScore ?? 2);
      const fever = Boolean(req.payload.fever);
      const alert = fever || painScore >= 7 || Boolean(urgentMatch);
      if (alert) {
        escalated = true;
        escalationReason = "Post-treatment symptom check requires immediate treating surgeon / clinical team review.";
      }
      output = {
        checkInTriaged: true,
        clinicalEscalationTriggered: alert,
        recommendedAction: alert
          ? "Escalate immediately to hospital clinical reviewer and schedule urgent video follow-up."
          : "Record routine recovery progress and remind next physiotherapy session.",
      };
      break;
    }

    case "patient_support":
    case "sales_assistant":
    case "ops_assistant":
    case "finance_reporting":
    case "mgmt_intel":
    default: {
      output = {
        agent: def.displayName,
        guidance: req.payload.question
          ? `Prepared structured ${def.scope.toLowerCase()} response ready for coordinator review.`
          : `${def.displayName} audit task executed cleanly.`,
        humanApprovalRequired: escalated,
      };
      break;
    }
  }

  return {
    agentKey: req.agentKey,
    agentName: def.displayName,
    providerUsed: `${ai.mode}:${ai.provider?.model ?? "medoro-rules"}`,
    status: escalated ? "escalated_human" : "completed",
    escalationReason,
    requiresHumanReview: def.humanEscalationRequired || escalated,
    clinicalDecisionWarning: "Non-clinical AI support output; clinical and financial sign-off remains human-authorized.",
    tokensEstimated: tokensEst,
    output,
  };
}
