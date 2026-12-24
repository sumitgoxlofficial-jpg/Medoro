import { generateKeyPairSync, randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { checkConnection } from "@/server/abdm/connection";
import { db } from "@/server/db";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("runs an audited credential and certificate check without reading patients or requesting an OTP", async () => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const key = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const secret = randomBytes(24).toString("hex");
  const fetcher = vi.fn(async (url: string) => {
    if (url === "https://dev.abdm.gov.in/api/hiecm/gateway/v3/sessions") return Response.json({ accessToken: secret, expiresIn: 30 });
    if (url === "https://abhasbx.abdm.gov.in/abha/api/v3/profile/public/certificate") {
      return Response.json({ publicKey: key, encryptionAlgorithm: "RSA/ECB/OAEPWithSHA-1AndMGF1Padding" });
    }
    throw new Error("Unexpected call");
  });
  vi.stubGlobal("fetch", fetcher);
  vi.stubEnv("ABDM_ENABLED", "false");
  expect(await checkConnection(ctx, ctx.branchId)).toBe("disabled");
  vi.stubEnv("ABDM_ENABLED", "true").stubEnv("ABDM_ENVIRONMENT", "sandbox")
    .stubEnv("ABDM_PHARMACY_CLIENT_ID", "test").stubEnv("ABDM_PHARMACY_CLIENT_SECRET", secret)
    .stubEnv("ABDM_SANDBOX_KEY", randomBytes(32).toString("hex"))
    .stubEnv("ABDM_SANDBOX_FACILITIES", "pharmacy:" + ctx.tenantId + ":" + ctx.branchId);
  await expect(checkConnection({ ...ctx, readOnly: true }, ctx.branchId)).rejects.toThrow();
  await expect(checkConnection({ ...ctx, perms: [] }, ctx.branchId)).rejects.toThrow();
  await expect(checkConnection(ctx, "other")).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  expect(await checkConnection(ctx, ctx.branchId)).toBe("connected");
  expect(fetcher).toHaveBeenCalledTimes(2);
  fetcher.mockRejectedValueOnce(new Error(secret));
  expect(await checkConnection(ctx, ctx.branchId)).toBe("failed");
  fetcher.mockResolvedValueOnce(Response.json({ accessToken: secret, expiresIn: 60 }))
    .mockResolvedValueOnce(Response.json({ publicKey: "invalid", encryptionAlgorithm: "none" }));
  expect(await checkConnection(ctx, ctx.branchId)).toBe("failed");
  expect(await checkConnection(ctx, ctx.branchId)).toBe("limited");
  expect(fetcher).toHaveBeenCalledTimes(5);
  const events = await db.auditEvent.findMany({ where: { tenantId: ctx.tenantId, entity: "abdm_connection" } });
  expect(events).toHaveLength(6);
  expect(JSON.stringify(events, (_, v) => typeof v === "bigint" ? v.toString() : v)).not.toContain(secret);
  expect(await db.abdmSession.count()).toBe(0);
});

it("reports ABDM's firewall block separately from a credential failure", async () => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  vi.stubEnv("ABDM_ENABLED", "true").stubEnv("ABDM_ENVIRONMENT", "sandbox")
    .stubEnv("ABDM_PHARMACY_CLIENT_ID", "test").stubEnv("ABDM_PHARMACY_CLIENT_SECRET", "synthetic")
    .stubEnv("ABDM_SANDBOX_KEY", randomBytes(32).toString("hex"))
    .stubEnv("ABDM_SANDBOX_FACILITIES", "pharmacy:" + ctx.tenantId + ":" + ctx.branchId);
  vi.stubGlobal("fetch", async () => new Response("<h1>403 ERROR</h1>", { status: 403, headers: { "Content-Type": "text/html" } }));
  expect(await checkConnection(ctx, ctx.branchId)).toBe("blocked");
  // A 403 from the ABDM application itself is JSON and stays an ordinary failure.
  vi.stubGlobal("fetch", async () => Response.json({ error: { code: "ABDM-1000" } }, { status: 403 }));
  expect(await checkConnection(ctx, ctx.branchId)).toBe("failed");
  const events = await db.auditEvent.findMany({ where: { tenantId: ctx.tenantId, entity: "abdm_connection" } });
  expect(events.map(e => e.action)).toEqual(expect.arrayContaining(["ABDM sandbox connection blocked", "ABDM sandbox connection failed"]));
});
