import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { UserError } from "@/server/action";
import { inviteContact, isPasswordLoginRole, PASSWORD_LOGIN_ROLES } from "@/domain/identity/contracts";
import { ensureHmsRolesForTenant, hospitalRolePermissions, newInviteCode } from "@/domain/identity/service";
import { HmsForbiddenError } from "../permissions";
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
  inviteHmsStaffSchema,
  setHmsUserPermSchema,
  updateHospitalSchema,
  updateHmsStaffSchema,
  upsertCustomHmsRoleSchema,
} from "./contracts";

function mapUniqueErr(e: unknown, msg: string): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    throw new UserError(msg);
  }
  throw e;
}

export async function getHmsOverview(ctx: HmsCtx) {
  if (ctx.hmsPerms.size === 0) {
    throw new HmsForbiddenError("hms.org.manage", "Access denied to Medoro HMS workspace.");
  }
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
  if (ctx.hmsPerms.size === 0) {
    throw new HmsForbiddenError("hms.org.manage", "Access denied to Medoro HMS hospitals.");
  }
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
  if (ctx.hmsPerms.size === 0) {
    throw new HmsForbiddenError("hms.org.manage", "Access denied to Medoro HMS departments.");
  }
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

export async function listHmsStaffTeam(ctx: HmsCtx) {
  authorizeHms(ctx, "hms.hospital.manage");
  const now = new Date();
  const [users, invites, roles, accesses] = await Promise.all([
    db.user.findMany({
      where: { tenantId: ctx.tenantId, isSupport: false },
      include: { role: true },
      orderBy: [{ active: "desc" }, { name: "asc" }],
    }),
    db.invite.findMany({
      where: { tenantId: ctx.tenantId, usedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
    }),
    db.role.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: [{ locked: "desc" }, { name: "asc" }],
    }),
    db.userHospitalAccess.findMany({
      where: { tenantId: ctx.tenantId, active: true },
      include: { hospital: { select: { id: true, code: true, name: true } } },
    }),
  ]);

  return {
    staff: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      employeeNo: u.employeeNo,
      active: u.active,
      mfaEnabled: u.mfaEnabled,
      mfaRequired: u.mfaRequired,
      roleName: u.role.name,
      rolePerms: u.role.permissions,
      permGrants: u.permGrants,
      permRevokes: u.permRevokes,
      isMe: u.id === ctx.userId,
      hospitalAccesses: accesses
        .filter((a) => a.userId === u.id)
        .map((a) => ({
          id: a.id,
          hospitalId: a.hospitalId,
          hospitalCode: a.hospital.code,
          hospitalName: a.hospital.name,
          scopeType: a.scopeType,
          departmentIds: a.departmentIds,
        })),
    })),
    invites: invites.map((inv) => ({
      id: inv.id,
      code: inv.code,
      name: inv.name,
      contact: inv.contact,
      roleName: inv.roleName,
      expiresAt: inv.expiresAt.toISOString(),
      isReset: Boolean(inv.userId),
    })),
    roles: roles.map((r) => ({
      id: r.id,
      name: r.name,
      permissions: r.permissions,
      locked: r.locked,
    })),
  };
}

export async function inviteHmsStaff(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.hospital.manage", { write: true });
  const i = inviteHmsStaffSchema.parse(raw);
  const c = inviteContact(i.contact);
  if (!c) throw new UserError("Enter a valid email address or 10-digit mobile number.");
  if (isPasswordLoginRole(i.roleName) && !c.email) {
    throw new UserError(`${i.roleName} accounts require an email address for password + 2FA login.`);
  }

  return db.$transaction(async (tx) => {
    await ensureHmsRolesForTenant(tx, ctx.tenantId);
    const taken = await tx.user.findFirst({
      where: {
        tenantId: ctx.tenantId,
        OR: [c.phone ? { phone: c.phone } : { email: c.email }],
      },
    });
    if (taken) throw new UserError("A staff member already uses this email or mobile number.");

    if (i.hospitalId) {
      const h = await tx.hospital.findFirst({ where: { id: i.hospitalId, tenantId: ctx.tenantId } });
      if (!h) throw new UserError("Hospital not found.");
    }
    if (i.doctorProfileId) {
      if (i.roleName !== "Doctor") throw new UserError("Only a Doctor invite can be bound to a doctor profile.");
      const dp = await tx.doctorProfile.findFirst({ where: { id: i.doctorProfileId, tenantId: ctx.tenantId }, select: { userId: true } });
      if (!dp) throw new UserError("Doctor profile not found.");
      if (dp.userId) throw new UserError("That doctor profile is already linked to a login.");
    }

    const contactKey = c.phone ?? c.email!;
    await tx.invite.updateMany({
      where: { tenantId: ctx.tenantId, contact: contactKey, usedAt: null },
      data: { expiresAt: new Date() },
    });

    const inv = await tx.invite.create({
      data: {
        tenantId: ctx.tenantId,
        code: newInviteCode(),
        name: i.name,
        contact: contactKey,
        roleName: i.roleName,
        hospitalId: i.hospitalId ?? null,
        doctorProfileId: i.doctorProfileId ?? null,
        createdBy: ctx.userId,
        expiresAt: new Date(Date.now() + 48 * 3600_000),
      },
    });

    const t = await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { code: true } });
    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "HMS staff invited",
      entity: "invite",
      entityId: inv.id,
      detail: `${i.name} · ${i.roleName} · ${contactKey}`,
      ip: ctx.ip ?? null,
    });

    return {
      inviteCode: inv.code,
      tenantCode: t.code,
      name: i.name,
      roleName: i.roleName,
      loginMode: isPasswordLoginRole(i.roleName) ? "email_password" : "employee_pin",
      expiresAt: inv.expiresAt.toISOString(),
    };
  });
}

export async function issueHmsStaffReset(ctx: HmsCtx, userId: string) {
  authorizeHms(ctx, "hms.hospital.manage", { write: true });
  return db.$transaction(async (tx) => {
    const u = await tx.user.findFirst({
      where: { id: userId, tenantId: ctx.tenantId, isSupport: false },
      include: { role: true },
    });
    if (!u) throw new UserError("Staff user not found.");
    if (u.role.name === "Owner") throw new UserError("Owners reset their password from the sign-in screen.");

    const pwdRole = isPasswordLoginRole(u.role.name);
    const contact = pwdRole ? u.email : u.phone ?? u.email;
    if (!contact) throw new UserError("This staff account has no email or mobile number on file.");

    const inv = await tx.invite.create({
      data: {
        tenantId: ctx.tenantId,
        code: newInviteCode(),
        name: u.name,
        contact,
        roleName: u.role.name,
        createdBy: ctx.userId,
        expiresAt: new Date(Date.now() + 48 * 3600_000),
        userId: u.id,
      },
    });
    await tx.user.update({ where: { id: u.id }, data: { tokenVersion: { increment: 1 } } });
    const t = await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { code: true } });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: pwdRole ? "HMS password reset issued" : "HMS PIN reset issued",
      entity: "user",
      entityId: u.id,
      detail: `${u.name} · active sessions invalidated`,
      ip: ctx.ip ?? null,
    });

    return { inviteCode: inv.code, tenantCode: t.code, name: u.name };
  });
}

export async function updateHmsStaffMember(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.hospital.manage", { write: true });
  const i = updateHmsStaffSchema.parse(raw);

  return db.$transaction(async (tx) => {
    const u = await tx.user.findFirst({
      where: { id: i.userId, tenantId: ctx.tenantId, isSupport: false },
      include: { role: true },
    });
    if (!u) throw new UserError("Staff user not found.");
    if (u.role.name === "Owner") throw new UserError("The organization owner account cannot be modified here.");
    if (isPasswordLoginRole(u.role.name) && !ctx.hmsPerms.has("hms.org.manage")) {
      throw new HmsForbiddenError("hms.org.manage", "Only organization administrators can modify executive HMS accounts.");
    }
    if (u.id === ctx.userId && i.active === false) {
      throw new UserError("You cannot deactivate your own account.");
    }

    const isOrgAdmin = ctx.hmsPerms.has("hms.org.manage");
    await ensureHmsRolesForTenant(tx, ctx.tenantId);
    const assignableRoles = await tx.role.findMany({
      where: isOrgAdmin
        ? { tenantId: ctx.tenantId, NOT: { name: "Owner" } }
        : { tenantId: ctx.tenantId, NOT: { name: { in: [...PASSWORD_LOGIN_ROLES] } } },
    });
    const roleByName = new Map(assignableRoles.map((r) => [r.name, r]));

    const data: Prisma.UserUpdateInput = {};
    const changes: string[] = [];

    const nextRole = i.roleName ? roleByName.get(i.roleName) : undefined;
    if (i.roleName && !nextRole) {
      throw new UserError(`Role "${i.roleName}" is unavailable or requires organization administrator privileges.`);
    }
    if (nextRole && nextRole.id !== u.roleId) {
      if (isPasswordLoginRole(nextRole.name) && !u.email) {
        throw new UserError(`${nextRole.name} requires an email address on the account.`);
      }
      data.role = { connect: { id: nextRole.id } };
      data.mfaRequired = isPasswordLoginRole(nextRole.name);
      changes.push(`role ${u.role.name} -> ${nextRole.name}`);
    }

    if (typeof i.active === "boolean" && i.active !== u.active) {
      data.active = i.active;
      changes.push(i.active ? "reactivated" : "suspended");
    }

    if (changes.length > 0 || i.revokeSessions) {
      data.tokenVersion = { increment: 1 };
      if (i.revokeSessions) changes.push("sessions revoked");
    }

    const updated = await tx.user.update({
      where: { id: u.id },
      data,
      include: { role: { select: { name: true } } },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "HMS staff member updated",
      entity: "user",
      entityId: u.id,
      detail: `${u.name}: ${changes.join(", ") || "session refresh"}`,
      ip: ctx.ip ?? null,
    });

    return updated;
  });
}

const PRIVILEGED_HMS_PERMS = new Set<string>([
  "hms.org.manage",
  "hms.audit.view",
  "hms.breakglass.review",
  "hms.sync.manage",
]);

export async function setHmsUserPermission(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.hospital.manage", { write: true });
  const i = setHmsUserPermSchema.parse(raw);
  if (PRIVILEGED_HMS_PERMS.has(i.perm) && !ctx.hmsPerms.has("hms.org.manage")) {
    throw new HmsForbiddenError("hms.org.manage", "Modifying governance permissions requires organization admin rights.");
  }

  return db.$transaction(async (tx) => {
    const u = await tx.user.findFirst({
      where: { id: i.userId, tenantId: ctx.tenantId, isSupport: false },
      include: { role: true },
    });
    if (!u) throw new UserError("Staff user not found.");
    if (u.role.name === "Owner") throw new UserError("The organization owner always holds full permissions.");

    const grants = u.permGrants.filter((p) => p !== i.perm);
    const revokes = u.permRevokes.filter((p) => p !== i.perm);
    if (i.mode === "grant") grants.push(i.perm);
    if (i.mode === "revoke") revokes.push(i.perm);

    const updated = await tx.user.update({
      where: { id: u.id },
      data: {
        permGrants: grants,
        permRevokes: revokes,
        tokenVersion: { increment: 1 },
      },
      select: { id: true, name: true, permGrants: true, permRevokes: true },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "HMS user permission modified",
      entity: "user",
      entityId: u.id,
      detail: `${u.name}: ${i.perm} -> ${i.mode}`,
      ip: ctx.ip ?? null,
    });

    return updated;
  });
}

export async function upsertCustomHmsRole(ctx: HmsCtx, raw: unknown) {
  authorizeHms(ctx, "hms.org.manage", { write: true });
  const i = upsertCustomHmsRoleSchema.parse(raw);
  if (i.roleName === "Owner") throw new UserError("Owner role cannot be overwritten.");

  return db.$transaction(async (tx) => {
    const existing = await tx.role.findFirst({ where: { tenantId: ctx.tenantId, name: i.roleName } });
    const baseExtra = existing
      ? existing.permissions.filter((p) => !p.startsWith("hms."))
      : hospitalRolePermissions(i.roleName).filter((p) => !p.startsWith("hms."));
    const mergedPerms = Array.from(new Set([...baseExtra, ...i.permissions]));

    const role = existing
      ? await tx.role.update({ where: { id: existing.id }, data: { permissions: mergedPerms } })
      : await tx.role.create({ data: { tenantId: ctx.tenantId, name: i.roleName, permissions: mergedPerms, locked: false } });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: existing ? "HMS role permissions updated" : "HMS custom role created",
      entity: "role",
      entityId: role.id,
      detail: `${role.name} (${mergedPerms.length} permissions)`,
      ip: ctx.ip ?? null,
    });

    return role;
  });
}
