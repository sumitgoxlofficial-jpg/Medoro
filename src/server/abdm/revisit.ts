import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { hit, userKey } from "@/server/ratelimit";
import { authorizeHospitalScope, logPatientAccess, type HmsCtx } from "@/domain/hms/context";
import { normalizePhone } from "@/domain/hms/patient/contracts";
import { abhaNumber } from "@/lib/abha";
import { zId } from "@/lib/id";
import { sandbox } from "./config";
import { fingerprint, open } from "./vault";

const input = z.strictObject({
  hospitalId: zId(),
  fullName: z.string().trim().min(1).max(245),
  phone: z.string().trim().regex(/^[+0-9 -]{10,18}$/).transform(normalizePhone).pipe(z.string().regex(/^[6-9]\d{9}$/)),
  dob: z.iso.date(),
  gender: z.enum(["male","female","other"]),
  abhaNumber: abhaNumber.transform(v => v.replaceAll("-", "")),
  abhaAddress: z.string().trim().toLowerCase().max(80).optional(),
  uhid: z.string().trim().max(100).optional(),
});
const name = (value: string) => value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
const mismatch = () => new UserError("No exact verified match. Check the details and review duplicates before registering.");

// The operator explicitly requests reuse. Never convert a QR or self-reported ABHA into a verified link.
export async function returningPatient(ctx: HmsCtx, raw: unknown) {
  const i = input.parse(raw);
  const hospitalId = i.hospitalId;
  const scope = { product: "hospital" as const, tenantId: ctx.tenantId, facilityId: hospitalId };
  const config = sandbox(scope);
  if (!config || ctx.realRole !== ctx.role || i.dob > new Date().toISOString().slice(0,10)) throw mismatch();
  await authorizeHospitalScope(db, ctx, { perm: "hms.patient.register", hospitalId, write: true });
  if (!(await hit({ name: "abdmRevisit", limit: 30, windowSec: 300, what: "returning patient searches" }, userKey(ctx))).ok)
    throw new UserError("Too many searches. Wait five minutes and try again.");
  const prefix = [scope.product, ctx.tenantId, hospitalId];
  const key = config.key;
  const lookup = fingerprint(key, "number", ...prefix, i.abhaNumber);
  return db.$transaction(async tx => {
    const link = await tx.abdmSession.findFirst({ where: { ...scope, hospitalId, lookup, status: "linked" },
      select: { id: true, patientId: true, binding: true, sealed: true } });
    if (!link?.patientId || !link.sealed) throw mismatch();
    const patient = await tx.patient.findFirst({ where: {
      id: link.patientId, tenantId: ctx.tenantId, registeredHospitalId: hospitalId,
      status: "active", isUnknownEmergency: false, gender: i.gender, dob: new Date(i.dob),
      ...(i.uhid ? { uhid: i.uhid } : {}),
    }, select: { id: true, fullName: true, phone: true, abhaNumber: true, abhaAddress: true } });
    if (!patient || name(patient.fullName) !== name(i.fullName) || normalizePhone(patient.phone) !== i.phone ||
        (patient.abhaNumber && patient.abhaNumber.replaceAll("-", "") !== i.abhaNumber)) throw mismatch();
    const binding = fingerprint(key, "subject", ...prefix, patient.id, patient.fullName, i.phone, patient.abhaNumber ?? "");
    if (binding !== link.binding) throw mismatch();
    const saved = z.object({ number: z.string(), address: z.string() }).parse(
      JSON.parse(open(key, JSON.stringify([...prefix, patient.id, link.id]), link.sealed)));
    if (saved.number !== i.abhaNumber || (i.abhaAddress && (i.abhaAddress !== saved.address ||
      (patient.abhaAddress && patient.abhaAddress.toLowerCase() !== i.abhaAddress)))) throw mismatch();
    const access = await authorizeHospitalScope(tx, ctx, { perm: "hms.patient.view", hospitalId, patientId: patient.id });
    await logPatientAccess(tx, { tenantId: ctx.tenantId, hospitalId, patientId: patient.id,
      userId: ctx.userId, userName: ctx.userName, accessType: access.via === "break_glass" ? "break_glass" : "search",
      breakGlassId: access.breakGlassId ?? null, resource: "patient_chart", resourceId: patient.id,
      reason: "Verified sandbox revisit lookup", ip: ctx.ip ?? null });
    return { id: patient.id };
  }, { isolationLevel: "Serializable" });
}
