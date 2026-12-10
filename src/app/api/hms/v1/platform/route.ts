import { readFile } from "node:fs/promises";
import { authorizeHms } from "@/domain/hms/context";
import { capabilitiesFor, licenceState } from "@/domain/hms/platform/hmis-licence";
import { parseDomainConfig } from "@/domain/hms/platform/domain-routing";
import { FLOWS, decideFlow, parseDataFlowConfig } from "@/domain/hms/platform/data-flow";
import { hmsApi } from "../_lib";

export const dynamic = "force-dynamic";

async function readLicence(): Promise<unknown> {
  const path = process.env.HMIS_LICENCE_FILE;
  if (!path) return null;
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return { licence: "", sig: "" }; }
}

/** Hospital-admin diagnostics: licence (verified offline), domain mapping and enabled outbound data flows. */
export async function GET(req: Request) {
  return hmsApi(req, async (ctx) => {
    authorizeHms(ctx, "hms.org.manage");
    const st = licenceState(await readLicence(), process.env.HMIS_LICENCE_PUBLIC_KEY, new Date());
    let domains: { hospital: string; host: string; portal: string; basePath: string | null }[] = [];
    let domainError: string | null = null;
    try { domains = parseDomainConfig(process.env.HMIS_DOMAINS).map((d) => ({ ...d, basePath: d.basePath ?? null })); } catch (e) { domainError = (e as Error).message; }
    let flows: { flow: string; allowed: boolean; reason: string }[] = [];
    let flowError: string | null = null;
    try {
      const cfg = parseDataFlowConfig(process.env.HMIS_DATA_FLOWS);
      flows = FLOWS.map((f) => ({ flow: f, ...decideFlow(cfg, f) }));
    } catch (e) { flowError = (e as Error).message; }
    return {
      licence: { status: st.status, hospitalCode: st.licence?.hospitalCode ?? null, validUntil: st.licence?.validUntil ?? null, daysLeft: st.daysLeft, notice: st.notice, capabilities: capabilitiesFor(st) },
      domains, domainError, flows, flowError,
      basePath: process.env.NEXT_BASE_PATH ?? null,
    };
  });
}
