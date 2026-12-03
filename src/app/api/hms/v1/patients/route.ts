import { findDuplicatePatients, registerPatient, searchPatients } from "@/domain/hms/patient/service";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? undefined;
  const qrToken = url.searchParams.get("qrToken") ?? undefined;
  const category = url.searchParams.get("category") ?? undefined;
  const checkDup = url.searchParams.get("checkDuplicate") === "1";

  if (checkDup) {
    return hmsApi(req, (ctx) =>
      findDuplicatePatients(ctx, {
        fullName: q ?? "",
        phone: url.searchParams.get("phone"),
        dob: url.searchParams.get("dob"),
        abhaNumber: url.searchParams.get("abhaNumber"),
        employeeHealthId: url.searchParams.get("employeeHealthId"),
        aadhaarLast4: url.searchParams.get("aadhaarLast4"),
      }),
    );
  }

  return hmsApi(req, (ctx) => searchPatients(ctx, { q, qrToken, category }));
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => registerPatient(ctx, body), { mutate: true, created: true });
}
