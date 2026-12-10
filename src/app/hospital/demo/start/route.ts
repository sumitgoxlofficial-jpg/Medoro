import { NextResponse } from "next/server";
import { clientInfo, createSession } from "@/server/auth";
import { rateLimit } from "@/server/rate-limit";
import { rejectCrossSite } from "@/server/csrf";
import { log } from "@/server/log";
import { demoEnabled, demoVisitor } from "@/domain/hms/demo/service";

export const dynamic = "force-dynamic";

const back = (req: Request, q: string) => NextResponse.redirect(new URL(`/hospital/demo?demo=${q}`, req.url), 303);

/**
 * "Try the live demo": signs the visitor in to the fictional Medoro Demo Hospital as a read-only user for one hour.
 * POST only (a form button), so link prefetchers and crawlers never open sessions.
 */
export async function POST(req: Request) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  if (!demoEnabled()) return back(req, "off");
  const { ip } = await clientInfo();
  if (!(await rateLimit("hms-demo:" + (ip ?? "unknown"), 20, 3600_000))) return back(req, "busy");
  try {
    const as = String((await req.formData().catch(() => null))?.get("as") ?? "admin");
    const v = await demoVisitor(as);
    await createSession(v.id, v.tokenVersion, { mfaPassed: true, expiresAt: new Date(Date.now() + 3600_000), device: "HMS live demo" });
    return NextResponse.redirect(new URL("/hms", req.url), 303);
  } catch (e) {
    log.error("HMS demo sign-in failed.", { err: e });
    return back(req, "error");
  }
}
