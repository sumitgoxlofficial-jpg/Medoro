import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: {} }));
vi.mock("@/server/auth", () => ({ hashPassword: async () => "" }));
vi.mock("@/staff/auth", () => ({ staffAudit: async () => {} }));
vi.mock("./identity", () => ({ syncPartnerStaff: async () => {} }));

const ok = { orgName: "Acme Staffing", repName: "Asha Rao", email: "Asha@Acme.in ", phone: "98765 43210", orgType: "Staffing / HR services", teamSize: "10 to 25" };

describe("operating partner application", () => {
  it("accepts a complete application and normalises it", async () => {
    const { applicationIn } = await import("./service");
    const r = applicationIn.parse(ok);
    expect(r.email).toBe("asha@acme.in");
    expect(r.phone).toBe("9876543210");
    expect(r.city).toBe("");
  });
  it("rejects bad phone, email and choices", async () => {
    const { applicationIn } = await import("./service");
    expect(applicationIn.safeParse({ ...ok, phone: "12345" }).success).toBe(false);
    expect(applicationIn.safeParse({ ...ok, email: "nope" }).success).toBe(false);
    expect(applicationIn.safeParse({ ...ok, teamSize: "huge" }).success).toBe(false);
    expect(applicationIn.safeParse({ ...ok, orgType: "" }).success).toBe(false);
  });
  it("rejects a filled honeypot", async () => {
    const { applicationIn } = await import("./service");
    expect(applicationIn.safeParse({ ...ok, website: "http://spam" }).success).toBe(false);
  });
});
