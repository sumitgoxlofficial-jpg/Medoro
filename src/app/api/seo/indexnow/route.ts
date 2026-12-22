import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { submitIndexNowBatch } from "@/domain/seo/dashboard";
import { requireStaff } from "@/staff/auth";

const SubmitSchema = z.object({
  paths: z.array(z.string().min(1)).max(500).optional(),
});

function hasCronAuth(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !auth.startsWith("Bearer ")) return false;
  const tok = auth.slice(7).trim();
  const a = Buffer.from(tok);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!hasCronAuth(req)) {
    await requireStaff(["super_admin"]);
  }
  const raw = await req.json().catch(() => ({}));
  const parsed = SubmitSchema.safeParse(raw);
  const result = await submitIndexNowBatch(parsed.success ? parsed.data.paths : undefined);
  return NextResponse.json(result, { status: result.ok ? 200 : result.status || 400 });
}
