import { afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { db } from "@/server/db";
import { createMedicine, receiveBatch } from "@/domain/inventory/service";
import { commitSale } from "@/domain/sales/service";
import { addDays, todayISO } from "@/lib/dates";
import { pharmacyPreview } from "@/server/abdm/pharmacy";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

afterEach(() => { vi.unstubAllEnvs(); });

it("reconciles a pharmacy fixture and excludes returns and other branches", async () => {
  await resetDb();
  await makePharmacy();
  const ctx = await ctxFor();
  const { tenantId, branchId } = ctx;
  await db.branch.update({ where: { id: branchId }, data: { drugLicence: "TEST" } });
  const customer = await db.customer.create({ data: { tenantId, name: "Test customer" } });
  const med = await createMedicine(ctx, { name: "Test tablet", generic: "Test", strength: "40 mg", form: "Tablet",
    manufacturer: "Test", pack: "15", mrp: "232", gstRate: 12, schedule: "", reorderLevel: 5, barcode: "", hsn: "3004", rack: "" });
  await receiveBatch(ctx, { medicineId: med, batchNo: "TEST", expiry: addDays(todayISO(), 400),
    qty: 10, cost: "30.00", mrp: "232.00", supplierId: null, invoiceNo: "" });
  const batch = await db.batch.findFirstOrThrow({ where: { medicineId: med } });
  const { saleId } = await commitSale(ctx, { idempotencyKey: "k_" + randomUUID().replace(/-/g, ""),
    lines: [{ medicineId: med, batchId: batch.id, qty: 2 }], customerId: customer.id, discountPct: 0, pay: { mode: "cash" } });
  vi.stubEnv("ABDM_ENVIRONMENT","sandbox").stubEnv("ABDM_SANDBOX_SERVICE","true")
    .stubEnv("ABDM_SANDBOX_SEED","s".repeat(36)).stubEnv("ABDM_SANDBOX_KEY","").stubEnv("ABDM_INVOICE_FIXTURE",saleId);
  expect(await pharmacyPreview(ctx)).toBeNull();
  vi.stubEnv("ABDM_CARE_FIXTURES", ["pharmacy",tenantId,branchId,customer.id].join(":"));
  expect(await pharmacyPreview(ctx)).toEqual({ gross: "464 INR", lines: 1 });
  expect(await pharmacyPreview(await ctxFor("Owner","Second"))).toBeNull();
  expect(await pharmacyPreview({ ...ctx, readOnly: true })).toBeNull();
  vi.stubEnv("ABDM_ENVIRONMENT","production");
  expect(await pharmacyPreview(ctx)).toBeNull();
  vi.stubEnv("ABDM_ENVIRONMENT","sandbox");
  await db.saleItem.updateMany({ where: { saleId }, data: { returnedQty: 1 } });
  expect(await pharmacyPreview(ctx)).toBeNull();
});
