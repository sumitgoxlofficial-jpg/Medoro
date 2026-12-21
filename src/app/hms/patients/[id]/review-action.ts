"use server";
import { requireHmsCtx } from "@/domain/hms/next-context";
import { reviewSource } from "@/server/abdm/chart-review";

export async function checkTestDocument(_: string, data: FormData) {
  const ctx = await requireHmsCtx();
  try {
    const kind = await reviewSource(ctx, Object.fromEntries(data));
    return (kind === "ImmunizationRecord" ? "Vaccination" : "Document") +
      " verified for local FHIR preview. Encryption and decryption passed. Nothing was sent to ABDM.";
  } catch {
    return "Preview unavailable. Check the source, patient scope, signing permissions and review details.";
  }
}
