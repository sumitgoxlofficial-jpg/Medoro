import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { UserError } from "@/server/action";
import {
  authorizeHms,
  authorizeHospitalScope,
  getOrgForTenant,
  logPatientAccess,
  requireOrgForTenant,
  type HmsCtx,
} from "../context";
import {
  bootstrapOrgSchema,
  breakGlassRequestSchema,
  breakGlassReviewSchema,
  createBuildingSchema,
  createDepartmentSchema,
  createHospitalSchema,
  grantHospitalAccessSchema,
  updateHospitalSchema,
} from "./contracts";

function mapUniqueErr(e: unknown, msg: string): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    throw new UserError(msg);
  }
  throw e;
}

export async function getHmsOverview(ctx: HmsCtx) {
  authorizeHms(ctx, "hms.doctor.view");
  const org = await getOrgForTenant(db, ctx.tenantId);
  if (!org) return { initialized: false as const, org: null, hospitals: [] };
  const hospitals = await db.hospital.findMany({
    where: { tenantId: ctx.tenantId, organizationId: org.id },
    include: {
      _count: { select: { buildings: true, departments: true, doctorProfiles: true, patients: true } },
    },
    orderBy: [{ active: "desc" }, { createdAt: "asc" }],
  });
  return { initialized: true as const, org, hospitals };
}

/**
 * Bootstraps the HospitalOrganization and first Hospital for an existing tenant,
 * creating standard default departments (OPD, Emergency, Pharmacy, Laboratory, Admin).
 */
export async function bootstrapHospitalOrg(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.org.manage", { write: true });
  const i = bootstrapOrgSchema.parse(raw);

  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.hospitalOrganization.findUnique({ where: { tenantId: ctx.tenantId } });
      if (existing) throw new UserError("Hospital organization is already initialized.");

      if (i.firstHospital.branchId) {
        const br = await tx.branch.findFirst({ where: { id: i.firstHospital.branchId, tenantId: ctx.tenantId } });
        if (!br) throw new UserError("Selected branch was not found in this tenant.");
      }

      const org = await tx.hospitalOrganization.create({
        data: {
          tenantId: ctx.tenantId,
          code: i.orgCode,
          name: i.orgName,
          legalName: i.legalName || null,
          orgType: i.orgType,
          registrationNo: i.registrationNo || null,
        },
      });

      const hospital = await tx.hospital.create({
        data: {
          tenantId: ctx.tenantId,
          organizationId: org.id,
          branchId: i.firstHospital.branchId ?? null,
          code: i.firstHospital.code,
          name: i.firstHospital.name,
          city: i.firstHospital.city || null,
          state: i.firstHospital.state || null,
          bedCapacity: i.firstHospital.bedCapacity,
        },
      });

      const defaultDepts = [
        { code: "GEN-MED", name: "General Medicine", category: "clinical" },
        { code: "CASUALTY", name: "Emergency & Casualty", category: "emergency" },
        { code: "ICU", name: "Intensive Care Unit", category: "icu" },
        { code: "LAB", name: "Central Laboratory", category: "diagnostic" },
        { code: "PHARM", name: "Hospital Pharmacy", category: "pharmacy" },
        { code: "ADMIN", name: "Hospital Administration", category: "admin" },
      ];
      await tx.hospitalDepartment.createMany({
        data: defaultDepts.map((d) => ({ tenantId: ctx.tenantId, hospitalId: hospital.id, ...d })),
      });

      await tx.userHospitalAccess.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          hospitalId: hospital.id,
          scopeType: "organization",
          canBreakGlass: true,
        },
      });

      await writeAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        userName: ctx.userName,
        action: "HMS organization initialized",
        entity: "hospital_organization",
        entityId: org.id,
        detail: `${org.code} · ${org.name} · Hospital ${hospital.code}`,
        ip: ctx.ip ?? null,
      });

      return { org, hospital };
    });
  } catch (e) {
    mapUniqueErr(e, "Organization code or hospital code is already in use.");
  }
}

export async function listHospitals(ctx: HmsCtx) {
  authorizeHms(ctx, "hms.doctor.view");
  const org = await getOrgForTenant(db, ctx.tenantId);
  if (!org) return [];
  return db.hospital.findMany({
    where: { tenantId: ctx.tenantId, organizationId: org.id },
    include: {
      buildings: { orderBy: { code: "asc" } },
      departments: { orderBy: { name: "asc" } },
    },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
}

export async function createHospital(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.hospital.manage", { write: true });
  const i = createHospitalSchema.parse(raw);

  try {
    return await db.$transaction(async (tx) => {
      const org = await requireOrgForTenant(tx, ctx.tenantId);
      if (i.branchId) {
        const br = await tx.branch.findFirst({ where: { id: i.branchId, tenantId: ctx.tenantId } });
        if (!br) throw new UserError("Branch not found in tenant.");
      }
      const hospital = await tx.hospital.create({
        data: {
          tenantId: ctx.tenantId,
          organizationId: org.id,
          branchId: i.branchId ?? null,
          code: i.code,
          name: i.name,
          address: i.address || null,
          city: i.city || null,
          state: i.state || null,
          pincode: i.pincode || null,
          phone: i.phone || null,
          email: i.email || null,
          bedCapacity: i.bedCapacity,
          ninId: i.ninId || null,
          rohiniId: i.rohiniId || null,
        },
      });
      await writeAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        userName: ctx.userName,
        action: "Hospital created",
        entity: "hospital",
        entityId: hospital.id,
        detail: `${hospital.code} · ${hospital.name}`,
        ip: ctx.ip ?? null,
      });
      return hospital;
    });
  } catch (e) {
    mapUniqueErr(e, `Hospital code ${i.code} already exists.`);
  }
}

export async function updateHospital(ctx: HmsCtx, hospitalId: string, raw: unknown) {
  await authorizeHospitalScope(db, ctx, { perm: "hms.hospital.manage", hospitalId, write: true });
  const i = updateHospitalSchema.parse(raw);

  return db.$transaction(async (tx) => {
    const existing = await tx.hospital.findFirst({ where: { id: hospitalId, tenantId: ctx.tenantId } });
    if (!existing) throw new UserError("Hospital not found.");
    const updated = await tx.hospital.updateMany({
      where: { id: hospitalId, tenantId: ctx.tenantId, version: i.version },
      data: {
        ...(i.name !== undefined ? { name: i.name } : {}),
        ...(i.address !== undefined ? { address: i.address || null } : {}),
        ...(i.city !== undefined ? { city: i.city || null } : {}),
        ...(i.state !== undefined ? { state: i.state || null } : {}),
        ...(i.pincode !== undefined ? { pincode: i.pincode || null } : {}),
        ...(i.phone !== undefined ? { phone: i.phone || null } : {}),
        ...(i.email !== undefined ? { email: i.email || null } : {}),
        ...(i.bedCapacity !== undefined ? { bedCapacity: i.bedCapacity } : {}),
        ...(i.ninId !== undefined ? { ninId: i.ninId || null } : {}),
        ...(i.rohiniId !== undefined ? { rohiniId: i.rohiniId || null } : {}),
        ...(i.active !== undefined ? { active: i.active } : {}),
        version: { increment: 1 },
      },
    });
    if (!updated.count) throw new UserError("Hospital record was updated by someone else. Refresh and try again.");
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Hospital updated",
      entity: "hospital",
      entityId: hospitalId,
      detail: existing.code,
      ip: ctx.ip ?? null,
    });
    return tx.hospital.findUniqueOrThrow({ where: { id: hospitalId } });
  });
}

export async function createBuilding(ctx: HmsCtx, raw: unknown) {
  const i = createBuildingSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.hospital.manage", hospitalId: i.hospitalId, write: true });
  try {
    return await db.$transaction(async (tx) => {
      const h = await tx.hospital.findFirst({ where: { id: i.hospitalId, tenantId: ctx.tenantId } });
      if (!h) throw new UserError("Hospital not found.");
      const b = await tx.hospitalBuilding.create({
        data: { tenantId: ctx.tenantId, hospitalId: i.hospitalId, code: i.code, name: i.name, floors: i.floors },
      });
      await writeAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        userName: ctx.userName,
        action: "Building added",
        entity: "hospital_building",
        entityId: b.id,
        detail: `${h.code} · ${b.code} (${b.name})`,
        ip: ctx.ip ?? null,
      });
      return b;
    });
  } catch (e) {
    mapUniqueErr(e, `Building code ${i.code} already exists in this hospital.`);
  }
}

export async function createDepartment(ctx: HmsCtx, raw: unknown) {
  const i = createDepartmentSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.hospital.manage", hospitalId: i.hospitalId, write: true });
  try {
    return await db.$transaction(async (tx) => {
      const h = await tx.hospital.findFirst({ where: { id: i.hospitalId, tenantId: ctx.tenantId } });
      if (!h) throw new UserError("Hospital not found.");
      if (i.buildingId) {
        const b = await tx.hospitalBuilding.findFirst({ where: { id: i.buildingId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } });
        if (!b) throw new UserError("Building not found in this hospital.");
      }
      if (i.headUserId) {
        const u = await tx.user.findFirst({ where: { id: i.headUserId, tenantId: ctx.tenantId, active: true } });
        if (!u) throw new UserError("Department head user not found.");
      }
      const d = await tx.hospitalDepartment.create({
        data: {
          tenantId: ctx.tenantId,
          hospitalId: i.hospitalId,
          buildingId: i.buildingId ?? null,
          code: i.code,
          name: i.name,
          category: i.category,
          floor: i.floor || null,
          headUserId: i.headUserId ?? null,
        },
      });
      await writeAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        userName: ctx.userName,
        action: "Department created",
        entity: "hospital_department",
        entityId: d.id,
        detail: `${h.code} · ${d.code} (${d.name})`,
        ip: ctx.ip ?? null,
      });
      return d;
    });
  } catch (e) {
    mapUniqueErr(e, `Department code ${i.code} already exists in this hospital.`);
  }
}

export async function listDepartments(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.doctor.view");
  return db.hospitalDepartment.findMany({
    where: { tenantId: ctx.tenantId, ...(hospitalId ? { hospitalId } : {}), active: true },
    include: { hospital: { select: { id: true, code: true, name: true } }, building: { select: { id: true, code: true, name: true } } },
    orderBy: [{ hospitalId: "asc" }, { name: "asc" }],
  });
}

export async function grantUserHospitalAccess(ctx: HmsCtx, raw: unknown) {
  const i = grantHospitalAccessSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.hospital.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const [u, h] = await Promise.all([
      tx.user.findFirst({ where: { id: i.userId, tenantId: ctx.tenantId } }),
      tx.hospital.findFirst({ where: { id: i.hospitalId, tenantId: ctx.tenantId } }),
    ]);
    if (!u) throw new UserError("User not found in tenant.");
    if (!h) throw new UserError("Hospital not found in tenant.");

    if (i.departmentIds.length > 0) {
      const count = await tx.hospitalDepartment.count({
        where: { tenantId: ctx.tenantId, hospitalId: i.hospitalId, id: { in: i.departmentIds } },
      });
      if (count !== i.departmentIds.length) throw new UserError("One or more departments do not belong to this hospital.");
    }

    const access = await tx.userHospitalAccess.upsert({
      where: { userId_hospitalId: { userId: i.userId, hospitalId: i.hospitalId } },
      create: {
        tenantId: ctx.tenantId,
        userId: i.userId,
        hospitalId: i.hospitalId,
        scopeType: i.scopeType,
        departmentIds: i.departmentIds,
        canBreakGlass: i.canBreakGlass,
        active: i.active,
      },
      update: {
        scopeType: i.scopeType,
        departmentIds: i.departmentIds,
        canBreakGlass: i.canBreakGlass,
        active: i.active,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "User hospital access updated",
      entity: "user_hospital_access",
      entityId: access.id,
      detail: `${u.name} → ${h.code} (${i.scopeType}${i.canBreakGlass ? ", break-glass allowed" : ""})`,
      ip: ctx.ip ?? null,
    });
    return access;
  });
}

export async function listUserHospitalAccess(ctx: HmsCtx, hospitalId?: string) {
  authorizeHms(ctx, "hms.hospital.manage");
  return db.userHospitalAccess.findMany({
    where: { tenantId: ctx.tenantId, ...(hospitalId ? { hospitalId } : {}) },
    include: {
      user: { select: { id: true, name: true, email: true, role: { select: { name: true } } } },
      hospital: { select: { id: true, code: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Invokes time-boxed emergency break-glass access to a patient record within the same tenant.
 * Requires `hms.breakglass.request` permission and `canBreakGlass` entitlement (or Org Admin).
 */
export async function requestBreakGlassAccess(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.breakglass.request", { write: true });
  const i = breakGlassRequestSchema.parse(raw);

  return db.$transaction(async (tx) => {
    const [hospital, patient, breakGlassAccess] = await Promise.all([
      tx.hospital.findFirst({ where: { id: i.hospitalId, tenantId: ctx.tenantId } }),
      tx.patient.findFirst({ where: { id: i.patientId, tenantId: ctx.tenantId } }),
      tx.userHospitalAccess.findFirst({
        where: { tenantId: ctx.tenantId, userId: ctx.userId, canBreakGlass: true, active: true },
      }),
    ]);
    if (!hospital) throw new UserError("Hospital not found.");
    if (!patient) throw new UserError("Patient not found.");
    const isOrgAdmin = ctx.hmsPerms.has("hms.org.manage") || (ctx.realRole === "Owner" && ctx.role === "Owner");
    if (!isOrgAdmin && !breakGlassAccess) {
      throw new UserError("Your profile is not authorized to invoke emergency break-glass access at this hospital.");
    }

    const grantedAt = new Date();
    const expiresAt = new Date(grantedAt.getTime() + i.durationMinutes * 60_000);
    const bg = await tx.breakGlassAccess.create({
      data: {
        tenantId: ctx.tenantId,
        hospitalId: i.hospitalId,
        userId: ctx.userId,
        patientId: i.patientId,
        reason: i.reason,
        emergencyContext: i.emergencyContext,
        grantedAt,
        expiresAt,
      },
    });

    await logPatientAccess(tx, {
      tenantId: ctx.tenantId,
      hospitalId: i.hospitalId,
      patientId: i.patientId,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "break_glass",
      resource: "patient_chart",
      resourceId: patient.id,
      breakGlassId: bg.id,
      reason: `${i.emergencyContext}: ${i.reason}`,
      ip: ctx.ip ?? null,
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Break-glass access invoked",
      entity: "break_glass_access",
      entityId: bg.id,
      detail: `Patient ${patient.uhid} @ ${hospital.code} · ${i.emergencyContext} (${i.durationMinutes}m)`,
      ip: ctx.ip ?? null,
    });

    return bg;
  });
}

export async function listBreakGlassEvents(ctx: HmsCtx, opts: { onlyPendingReview?: boolean } = {}) {
  authorizeHms(ctx, "hms.breakglass.review");
  return db.breakGlassAccess.findMany({
    where: { tenantId: ctx.tenantId, ...(opts.onlyPendingReview ? { reviewedAt: null } : {}) },
    include: {
      hospital: { select: { id: true, code: true, name: true } },
      patient: { select: { id: true, uhid: true, fullName: true } },
    },
    orderBy: { grantedAt: "desc" },
    take: 200,
  });
}

export async function reviewBreakGlassAccess(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.breakglass.review", { write: true });
  const i = breakGlassReviewSchema.parse(raw);

  return db.$transaction(async (tx) => {
    const bg = await tx.breakGlassAccess.findFirst({
      where: { id: i.breakGlassId, tenantId: ctx.tenantId },
      include: { patient: { select: { uhid: true } } },
    });
    if (!bg) throw new UserError("Break-glass record not found.");
    const now = new Date();
    const updated = await tx.breakGlassAccess.update({
      where: { id: bg.id },
      data: {
        reviewedBy: ctx.userId,
        reviewedAt: now,
        reviewNote: i.reviewNote,
        ...(i.revokeImmediately && !bg.revokedAt ? { revokedAt: now, revokedBy: ctx.userId } : {}),
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Break-glass access reviewed",
      entity: "break_glass_access",
      entityId: bg.id,
      detail: `Patient ${bg.patient.uhid} · ${i.revokeImmediately ? "revoked & " : ""}reviewed: ${i.reviewNote}`,
      ip: ctx.ip ?? null,
    });
    return updated;
  });
}

export async function listHmsAuditEvents(ctx: HmsCtx, take = 100) {
  authorizeHms(ctx, "hms.audit.view");
  return db.auditEvent.findMany({
    where: { tenantId: ctx.tenantId },
    orderBy: { id: "desc" },
    take: Math.min(Math.max(take, 1), 500),
  });
}
