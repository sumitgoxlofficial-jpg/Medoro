import "server-only";
import { generateKeyPairSync, sign } from "node:crypto";
import { db } from "@/server/db";
import { can, type Ctx } from "@/server/context";
import { cartTotals } from "@/lib/money";
import { configuration } from "./config";
import { careEnabled } from "./care";
import { clinicalDraft } from "./clinical";
import { localManifest, openRehearsal } from "./rehearsal";
import { fingerprint } from "./vault";

// Only an operator-designated synthetic sale. No browser-supplied selection.
export async function pharmacyPreview(ctx: Ctx) {
  const id = process.env.ABDM_INVOICE_FIXTURE;
  if (!id || process.env.ABDM_SANDBOX_SERVICE !== "true" || process.env.ABDM_ENVIRONMENT !== "sandbox" ||
      ctx.readOnly || ctx.locked || ctx.moved || ctx.mustMove || ctx.realRole !== ctx.role ||
      !can(ctx, "users") || !can(ctx, "sale") || !ctx.branches.some(b => b.id === ctx.branchId)) return null;
  const { tenantId, branchId } = ctx;
  const scope = { product: "pharmacy", tenantId, facilityId: branchId } as const;
  const seed = configuration("pharmacy").key;
  if (!seed || !/^[a-f0-9]{64}$/i.test(seed)) return null;
  const key = Buffer.from(seed, "hex");
  try {
    return await db.$transaction(async tx => {
      const s = await tx.sale.findFirst({ where: { id, tenantId, branchId, provisional: false, voided: null,
        customer: { tenantId, erasedAt: null, gstin: null } },
        select: { customer: { select: { id: true, name: true } }, items: { orderBy: { id: "asc" } },
          at: true, discountPct: true, subtotalPaise: true, taxablePaise: true, totalPaise: true,
          cgstPaise: true, sgstPaise: true, igstPaise: true, discountPaise: true, roundOffPaise: true,
          patientName: true, customerGstin: true } });
      if (!s?.customer || !careEnabled(scope, s.customer.id) || s.customerGstin || s.patientName ||
          s.igstPaise || s.roundOffPaise || s.discountPaise || Number(s.discountPct) !== 0 ||
          !s.items.length || s.items.length > 100 || s.items.some(i => i.returnedQty || i.qty <= 0 || i.discountPaise) ||
          await tx.salesReturn.count({ where: { saleId: id } })) return null;
      const branch = await tx.branch.findFirst({ where: { id: branchId, tenantId, active: true, tenant: { product: "pharmacy" } },
        select: { name: true, drugLicence: true } });
      if (!branch?.drugLicence) return null;
      const batches = await tx.batch.findMany({ where: { tenantId, branchId, id: { in: s.items.map(i => i.batchId) },
        medicine: { tenantId } }, select: { id: true, medicineId: true, medicine: { select: { name: true } } } });
      const t = cartTotals(s.items.map(i => ({ qty: i.qty, gstRate: i.gstRate, mrpPaise: Number(i.mrpPaise) })), 0);
      if (!Number.isSafeInteger(t.total) || t.roundOff || BigInt(t.mrpTotal) !== s.subtotalPaise ||
          BigInt(t.taxable) !== s.taxablePaise || BigInt(t.total) !== s.totalPaise ||
          BigInt(t.cgst) !== s.cgstPaise || BigInt(t.sgst) !== s.sgstPaise) return null;
      // Split cumulative tax to conserve odd paise across multiple lines.
      let tax = 0;
      const medicines = s.items.map((i, index) => {
        const batch = batches.find(b => b.id === i.batchId && b.medicineId === i.medicineId);
        const line = t.lines[index];
        if (!batch || BigInt(line.taxable) !== i.taxablePaise) throw Error("Inconsistent sale");
        const cgst = Math.floor((tax + line.tax) / 2) - Math.floor(tax / 2);
        tax += line.tax;
        return { name: batch.medicine.name + " × " + i.qty + (i.loose ? " units" : " packs"),
          totalPaise: line.net, cgst, sgst: line.tax - cgst };
      });
      const actor = { ...scope, patientId: s.customer.id, clinician: ctx.userId, hiu: "test-viewer" };
      const draft = clinicalDraft(key, actor, { ...actor, id, version: 1, status: "final", issued: s.at,
        patientName: s.customer.name, uhid: fingerprint(key, "customer", tenantId, s.customer.id),
        author: branch.name, registration: branch.drugLicence, event: { kind: "Invoice", medicines, totalPaise: t.total } });
      const bytes = localManifest(actor, "Invoice", draft.bundle, draft.context);
      const pair = generateKeyPairSync("ed25519");
      const channel = openRehearsal(bytes, sign(null, bytes, pair.privateKey), pair.publicKey, actor,
        () => process.env.ABDM_INVOICE_FIXTURE === id && careEnabled(scope, actor.patientId));
      const doc = channel.view(actor, channel.send(draft.bundle));
      return { gross: doc.lines.find(l => l.kind === "Invoice")?.detail, lines: medicines.length };
    }, { isolationLevel: "RepeatableRead" });
  } catch { return null; }
  finally { key.fill(0); }
}
