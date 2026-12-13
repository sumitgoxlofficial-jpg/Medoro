import { createPharmacy, listPharmacies } from "@/domain/pharmaflow/admin";
import { pfApi, readJson } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) { return pfApi(req, (ctx) => listPharmacies(ctx)); }
export async function POST(req: Request) { const body = await readJson(req); return pfApi(req, (ctx) => createPharmacy(ctx, body), { mutate: true, created: true }); }
