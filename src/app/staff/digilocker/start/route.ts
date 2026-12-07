import { getStaff } from "@/staff/auth";
import { UserError } from "@/server/action";
import { beginConsentFlow, digilockerAuthConfig } from "@/staff/apisetu-digilocker";

export const dynamic = "force-dynamic";

/** Starts consented API Setu / DigiLocker verification exclusively for signed-in reference partners. */
export async function GET(req: Request) {
  const to = (path: string) => Response.redirect(new URL(path, req.url), 302);
  const s = await getStaff();
  if (!s || s.role !== "partner") return to("/staff/login");
  if (!digilockerAuthConfig()) return to("/staff/sales?digilocker=off");
  const u = new URL(req.url);
  if (u.searchParams.get("consent") !== "1") {
    return to("/staff/sales?digilocker=failed&why=" + encodeURIComponent("Tick consent and save your current address first."));
  }
  try {
    return Response.redirect(await beginConsentFlow(s.id, { consentGiven: true }), 302);
  } catch (e) {
    return to(
      "/staff/sales?digilocker=failed&why=" +
        encodeURIComponent(e instanceof UserError ? e.message : "Could not start DigiLocker verification."),
    );
  }
}
