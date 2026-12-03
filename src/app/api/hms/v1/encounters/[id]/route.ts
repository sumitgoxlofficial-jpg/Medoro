import {
  addDiagnosis,
  createClinicalReferral,
  createLabOrder,
  createPrescription,
  createRadiologyOrder,
  getEncounterDetail,
  saveClinicalNote,
  signAndCompleteEncounter,
  signClinicalNote,
} from "@/domain/hms/encounter/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return hmsApi(req, (ctx) => getEncounterDetail(ctx, id));
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = String(body?.kind ?? "");
  const payload = { ...(body ?? {}), encounterId: id };

  return hmsApi(
    req,
    (ctx) => {
      switch (kind) {
        case "note":
          return saveClinicalNote(ctx, payload);
        case "sign_note":
          return signClinicalNote(ctx, String(body?.noteId ?? ""), String(body?.hospitalId ?? ""));
        case "diagnosis":
          return addDiagnosis(ctx, payload);
        case "prescription":
          return createPrescription(ctx, payload);
        case "lab_order":
          return createLabOrder(ctx, payload);
        case "radiology_order":
          return createRadiologyOrder(ctx, payload);
        case "referral":
          return createClinicalReferral(ctx, payload);
        case "sign_encounter":
          return signAndCompleteEncounter(ctx, payload);
        default:
          throw new Error("Unsupported encounter action.");
      }
    },
    { mutate: true },
  );
}
