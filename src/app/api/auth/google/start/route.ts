import { getCtx } from "@/server/context";
import { readSession } from "@/server/auth";
import { beginGoogle, googleLogin } from "@/server/google-oidc";
import { careersPath } from "@/server/applicant";
import { safeAuthNext } from "@/lib/auth-next";

export const dynamic = "force-dynamic";

type RedirectFn = (path: string) => Response;
type GoogleConfig = NonNullable<ReturnType<typeof googleLogin>>;

function makeRedirect(reqUrl: string, g: GoogleConfig | null): RedirectFn {
  const origin = g ? new URL(g.redirect).origin : new URL(reqUrl).origin;
  return (path: string) => Response.redirect(new URL(path, origin), 302);
}

async function handleCareers(g: GoogleConfig | null, url: URL, to: RedirectFn): Promise<Response> {
  const next = careersPath(url.searchParams.get("next"));
  if (!g) return to(`${next}${next.includes("?") ? "&" : "?"}signin=off`);
  return Response.redirect(await beginGoogle("careers", next), 302);
}

async function handlePartner(g: GoogleConfig | null, to: RedirectFn): Promise<Response> {
  if (!g) return to("/staff/login?google=off");
  return Response.redirect(await beginGoogle("partner"), 302);
}

async function handleLink(to: RedirectFn): Promise<Response> {
  const ctx = await getCtx();
  if (!ctx || ctx.readOnly) return to("/signin");
  return Response.redirect(await beginGoogle("link", ""), 302);
}

async function handleSignIn(url: URL, to: RedirectFn): Promise<Response> {
  const rawNext = url.searchParams.get("next");
  const safeNext = safeAuthNext(rawNext);
  if (await readSession()) return to(safeNext ?? "/app");
  const next = rawNext === "dist" ? "dist" : rawNext === "hms" ? "hms" : (safeNext ?? "");
  return Response.redirect(await beginGoogle("signin", next), 302);
}

/** /api/auth/google/start?intent=signin|link|partner|careers → Google's consent screen. */
export async function GET(req: Request) {
  const g = googleLogin();
  const url = new URL(req.url);
  const to = makeRedirect(req.url, g);
  const rawIntent = url.searchParams.get("intent");

  if (rawIntent === "careers") return handleCareers(g, url, to);
  if (rawIntent === "partner") return handlePartner(g, to);
  if (!g) return to("/signin?google=off");
  if (rawIntent === "link") return handleLink(to);
  return handleSignIn(url, to);
}
