import { ZodError } from "zod";
import { UserError } from "@/server/action";
import { enforce, RateLimitError } from "@/server/ratelimit";
import { rejectCrossSite } from "@/server/csrf";
import { log } from "@/server/log";
import {
  createPublicPreRegistration,
  listPublicHospitalsForPreReg,
  lookupPublicPreRegistration,
} from "@/domain/hms/preregistration/service";

export const dynamic = "force-dynamic";

function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

function handlePublicError(e: unknown) {
  if (e instanceof RateLimitError) {
    return Response.json({ error: e.message }, { status: 429, headers: { "Retry-After": String(e.retryAfterSec) } });
  }
  if (e instanceof ZodError) {
    return Response.json({ error: e.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }
  if (e instanceof UserError) {
    return Response.json({ error: e.message }, { status: 400 });
  }
  log.error("Public pre-registration API failed", { err: e });
  return Response.json({ error: "Unable to process hospital pre-registration right now." }, { status: 500 });
}

export async function GET(req: Request) {
  try {
    const sp = new URL(req.url).searchParams;
    const preRegNo = sp.get("preRegNo");
    const phone = sp.get("phone");

    if (preRegNo || phone) {
      await enforce("preRegLookup", clientIp(req));
      const slip = await lookupPublicPreRegistration({ preRegNo: preRegNo ?? "", phone: phone ?? "" });
      return Response.json({ data: slip }, { headers: { "Cache-Control": "no-store" } });
    }

    const directory = await listPublicHospitalsForPreReg();
    return Response.json({ data: directory }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return handlePublicError(e);
  }
}

export async function POST(req: Request) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  try {
    await enforce("preReg", clientIp(req));
    const body = await req.json();
    const slip = await createPublicPreRegistration(body);
    return Response.json({ data: slip }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return handlePublicError(e);
  }
}
