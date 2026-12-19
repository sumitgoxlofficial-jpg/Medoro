import "server-only";
import { z } from "zod";
import type { Scope } from "./config";

// No Aadhaar input is accepted over HTTP. Only NHA-assigned synthetic fixtures belong here.
const fixture = z.object({
  aadhaar: z.string().regex(/^\d{12}$/),
  mobile: z.string().regex(/^[6-9]\d{9}$/),
  name: z.string().trim().min(1),
  verifyMobile: z.boolean(),
});
export function enrolFixture(scope: Scope, id: string, name: string, mobile: string) {
  if (process.env.ABDM_SANDBOX_SERVICE !== "true" || process.env.ABDM_ENVIRONMENT !== "sandbox") return null;
  try {
    const records = JSON.parse(process.env.ABDM_TEST_ENROLMENTS || "{}");
    const test = fixture.parse(records[[scope.product, scope.tenantId, scope.facilityId, id].join(":")]);
    return test.name === name && test.mobile === mobile ? test : null;
  } catch { return null; }
}
