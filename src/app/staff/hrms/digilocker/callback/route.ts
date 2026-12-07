import { UserError } from "@/server/action";
import { log } from "@/server/log";
import { audit } from "@/staff/hrms/auth";
import { refreshKyc } from "@/staff/hrms/kyc";
import { staffAudit } from "@/staff/auth";
import { finishConsentFlow } from "@/staff/apisetu-digilocker";

export const dynamic = "force-dynamic";

/**
 * Shared registered API Setu / DigiLocker callback for MEDORO employees and reference partners.
 * Validates the sealed flow cookie + state before inspecting authorization codes or error parameters.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  let targetBase = "/staff/hrms";
  let q: string;

  try {
    const r = await finishConsentFlow({
      code: u.searchParams.get("code") ?? "",
      state: u.searchParams.get("state") ?? "",
      error: u.searchParams.get("error") ?? undefined,
      errorDescription: u.searchParams.get("error_description") ?? undefined,
    });
    targetBase = r.actorKind === "partner" ? "/staff/sales" : "/staff/hrms";

    if (r.actorKind === "team") {
      await refreshKyc(r.staffId);
      if (r.result === "verified") {
        await audit({ id: r.staffId, name: "Employee" }, "Aadhaar verified with DigiLocker", `address=${r.addressStatus}; pan=${r.panStatus}`);
      } else {
        await audit({ id: r.staffId, name: "Employee" }, "DigiLocker identity/address review required", r.result);
      }
    } else {
      await staffAudit(
        { id: r.staffId, name: "Reference partner" },
        r.result === "verified" ? "Partner DigiLocker verified" : "Partner DigiLocker check needs follow-up",
        `result=${r.result}; address=${r.addressStatus}; pan=${r.panStatus}`,
      );
    }

    if (r.result === "verified") {
      q = "digilocker=verified";
    } else if (r.result === "needs_address_proof") {
      q = "digilocker=needs_address_proof&why=" + encodeURIComponent(r.why.join(" "));
    } else {
      q = "digilocker=review&why=" + encodeURIComponent(r.why.join(" "));
    }
  } catch (e) {
    if (!(e instanceof UserError)) log.error("digilocker verify failed", { err: e });
    q = u.searchParams.has("error")
      ? "digilocker=denied"
      : "digilocker=failed&why=" + encodeURIComponent(e instanceof UserError ? e.message : "Something went wrong. Try again, or upload proof documents.");
  }

  const next = `${targetBase}?${q}`.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${next}"><title>Checking…</title></head><body style="font-family:system-ui;padding:2rem"><p>Completing verification… <a href="${next}">Continue</a></p></body></html>`,
    {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" },
    },
  );
}
