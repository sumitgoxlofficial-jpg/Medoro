import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/staff/auth";
import { runLivePageAudit } from "@/domain/seo/dashboard";

const AuditReqSchema = z.object({
  path: z.string().min(1).max(240),
});

export async function POST(req: Request) {
  await requireStaff(["super_admin"]);
  try {
    const body = AuditReqSchema.parse(await req.json());
    const result = await runLivePageAudit(body.path);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Audit failed" }, { status: 400 });
  }
}
