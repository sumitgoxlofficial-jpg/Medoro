import {
  addPatientAllergy,
  addPatientMedicalHistory,
  amendMedicalHistory,
  getPatientChart,
  grantFamilyAccess,
  grantPatientConsent,
  revokePatientConsent,
  signMedicalHistory,
  updatePatientDemographics,
} from "@/domain/hms/patient/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const hospitalId = new URL(req.url).searchParams.get("hospitalId") ?? undefined;
  return hmsApi(req, (ctx) => getPatientChart(ctx, id, hospitalId));
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const hospitalId = String(body?.hospitalId ?? "");
  return hmsApi(req, (ctx) => updatePatientDemographics(ctx, id, hospitalId, body), { mutate: true });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = String(body?.kind ?? "");
  const payload = { ...(body ?? {}), patientId: id };

  return hmsApi(
    req,
    (ctx) => {
      switch (kind) {
        case "allergy":
          return addPatientAllergy(ctx, payload);
        case "history":
          return addPatientMedicalHistory(ctx, payload);
        case "history_sign":
          return signMedicalHistory(ctx, String(body?.historyId ?? ""), String(body?.hospitalId ?? ""));
        case "history_amend":
          return amendMedicalHistory(ctx, payload);
        case "consent_grant":
          return grantPatientConsent(ctx, payload);
        case "consent_revoke":
          return revokePatientConsent(ctx, payload);
        case "family_grant":
          return grantFamilyAccess(ctx, payload);
        default:
          return updatePatientDemographics(ctx, id, String(body?.hospitalId ?? ""), payload);
      }
    },
    { mutate: true },
  );
}
