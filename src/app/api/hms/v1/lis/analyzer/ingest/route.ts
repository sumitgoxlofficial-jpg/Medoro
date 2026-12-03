import { ingestAnalyzerPayload } from "@/domain/hms/lis/service";
import { hmsApi } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { hospitalId?: string; rawMessage?: string } | null;
  return hmsApi(
    req,
    (ctx) => ingestAnalyzerPayload(ctx, String(body?.hospitalId ?? ""), String(body?.rawMessage ?? "")),
    { mutate: true, created: true },
  );
}
