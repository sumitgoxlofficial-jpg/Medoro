import { getCtx } from "@/server/context";
import { rejectCrossSite } from "@/server/csrf";
import { command, identity } from "@/server/abdm/identity";

function reply(body: unknown, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const ctx = await getCtx();
  if (!ctx) return reply({ error: "Sign in again." }, 401);
  const parsed = command.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Check the ABHA number or six-digit code." }, 400);
  try {
    const result = await identity(ctx, parsed.data);
    return "limited" in result ? reply({ error: "Too many requests. Wait 15 minutes." }, 429) : reply(result, 200);
  } catch {
    return reply({ error: "Could not complete this request. Check access, the saved name and mobile number, then start again." }, 403);
  }
}
