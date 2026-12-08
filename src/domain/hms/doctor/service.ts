import { Prisma } from "@prisma/client";
import { db } from "@/server/db";
import { writeAudit } from "@/server/audit";
import { UserError } from "@/server/action";
import { authorizeHms, authorizeHospitalScope, requireOrgForTenant, type HmsCtx } from "../context";
import { createClinicalDoctorSchema, updateClinicalDoctorSchema, upsertDoctorScheduleSchema } from "./contracts";

export async function createClinicalDoctor(ctx: HmsCtx, raw: unknown) {
  const i = createClinicalDoctorSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.doctor.manage", hospitalId: i.primaryHospitalId, write: true });

  try {
    return await db.$transaction(async (tx) => {
      const org = await requireOrgForTenant(tx, ctx.tenantId);
      const dept = await tx.hospitalDepartment.findFirst({
        where: { id: i.departmentId, hospitalId: i.primaryHospitalId, tenantId: ctx.tenantId },
      });
      if (!dept) throw new UserError("Department not found in the selected hospital.");

      if (i.userId) {
        const u = await tx.user.findFirst({ where: { id: i.userId, tenantId: ctx.tenantId } });
        if (!u) throw new UserError("Linked user not found in tenant.");
      }

      // Optionally bridge to existing Pharmacy prescriber master (Doctor table)
      let legacyDoctorId = i.legacyDoctorId ?? null;
      if (!legacyDoctorId) {
        const existingLegacy = await tx.doctor.findFirst({
          where: { tenantId: ctx.tenantId, regNo: i.registrationNo },
        });
        if (existingLegacy) {
          legacyDoctorId = existingLegacy.id;
        } else {
          const createdLegacy = await tx.doctor.create({
            data: {
              tenantId: ctx.tenantId,
              name: i.fullName,
              qualification: i.qualification,
              regNo: i.registrationNo,
              clinic: dept.name,
            },
          });
          legacyDoctorId = createdLegacy.id;
        }
      }

      const profile = await tx.doctorProfile.create({
        data: {
          tenantId: ctx.tenantId,
          organizationId: org.id,
          primaryHospitalId: i.primaryHospitalId,
          departmentId: i.departmentId,
          userId: i.userId ?? null,
          legacyDoctorId,
          employeeCode: i.employeeCode || null,
          fullName: i.fullName,
          qualification: i.qualification,
          specialization: i.specialization,
          subSpecialization: i.subSpecialization || null,
          registrationCouncil: i.registrationCouncil || null,
          registrationNo: i.registrationNo,
          registrationValidUntil: i.registrationValidUntil ? new Date(`${i.registrationValidUntil}T00:00:00.000Z`) : null,
          hprId: i.hprId || null,
          consultationFeePaise: BigInt(Math.round(i.consultationFeeRupees * 100)),
          followUpFeePaise: BigInt(Math.round(i.followUpFeeRupees * 100)),
          opdSlotMinutes: i.opdSlotMinutes,
        },
      });

      await writeAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        userName: ctx.userName,
        action: "Clinical doctor profile created",
        entity: "doctor_profile",
        entityId: profile.id,
        detail: `Dr ${profile.fullName} · ${profile.specialization} · Reg ${profile.registrationNo}`,
        ip: ctx.ip ?? null,
      });
      return profile;
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new UserError(`Registration number ${i.registrationNo} or linked user is already assigned to another doctor.`);
    }
    throw e;
  }
}

export async function updateClinicalDoctor(ctx: HmsCtx, doctorId: string, raw: unknown) {
  const i = updateClinicalDoctorSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const existing = await tx.doctorProfile.findFirst({ where: { id: doctorId, tenantId: ctx.tenantId } });
    if (!existing) throw new UserError("Doctor profile not found.");
    await authorizeHospitalScope(tx, ctx, {
      perm: "hms.doctor.manage",
      hospitalId: i.primaryHospitalId ?? existing.primaryHospitalId,
      write: true,
    });

    if (i.departmentId) {
      const dept = await tx.hospitalDepartment.findFirst({
        where: { id: i.departmentId, hospitalId: i.primaryHospitalId ?? existing.primaryHospitalId, tenantId: ctx.tenantId },
      });
      if (!dept) throw new UserError("Department not found in selected hospital.");
    }

    // Linking a login account is what makes "my appointments" work on the doctor's dashboard.
    if (i.userId) {
      const u = await tx.user.findFirst({ where: { id: i.userId, tenantId: ctx.tenantId, active: true, isSupport: false } });
      if (!u) throw new UserError("Linked user not found in tenant.");
    }

    let updated: { count: number };
    try {
      updated = await tx.doctorProfile.updateMany({
      where: { id: doctorId, tenantId: ctx.tenantId, version: i.version },
      data: {
        ...(i.userId !== undefined ? { userId: i.userId } : {}),
        ...(i.primaryHospitalId !== undefined ? { primaryHospitalId: i.primaryHospitalId } : {}),
        ...(i.departmentId !== undefined ? { departmentId: i.departmentId } : {}),
        ...(i.employeeCode !== undefined ? { employeeCode: i.employeeCode || null } : {}),
        ...(i.fullName !== undefined ? { fullName: i.fullName } : {}),
        ...(i.qualification !== undefined ? { qualification: i.qualification } : {}),
        ...(i.specialization !== undefined ? { specialization: i.specialization } : {}),
        ...(i.subSpecialization !== undefined ? { subSpecialization: i.subSpecialization || null } : {}),
        ...(i.registrationCouncil !== undefined ? { registrationCouncil: i.registrationCouncil || null } : {}),
        ...(i.registrationNo !== undefined ? { registrationNo: i.registrationNo } : {}),
        ...(i.registrationValidUntil !== undefined
          ? { registrationValidUntil: i.registrationValidUntil ? new Date(`${i.registrationValidUntil}T00:00:00.000Z`) : null }
          : {}),
        ...(i.hprId !== undefined ? { hprId: i.hprId || null } : {}),
        ...(i.consultationFeeRupees !== undefined ? { consultationFeePaise: BigInt(Math.round(i.consultationFeeRupees * 100)) } : {}),
        ...(i.followUpFeeRupees !== undefined ? { followUpFeePaise: BigInt(Math.round(i.followUpFeeRupees * 100)) } : {}),
        ...(i.opdSlotMinutes !== undefined ? { opdSlotMinutes: i.opdSlotMinutes } : {}),
        ...(i.status !== undefined ? { status: i.status } : {}),
        version: { increment: 1 },
      },
    });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        throw new UserError("That login account is already linked to another doctor.");
      }
      throw e;
    }
    if (!updated.count) throw new UserError("Doctor profile changed concurrently. Reload and try again.");

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Clinical doctor profile updated",
      entity: "doctor_profile",
      entityId: doctorId,
      detail: `Dr ${i.fullName ?? existing.fullName}`,
      ip: ctx.ip ?? null,
    });
    return tx.doctorProfile.findUniqueOrThrow({ where: { id: doctorId } });
  });
}

export async function listClinicalDoctors(
  ctx: HmsCtx,
  opts: { hospitalId?: string; departmentId?: string; q?: string } = {},
) {
  authorizeHms(ctx, "hms.doctor.view");
  const q = opts.q?.trim();
  return db.doctorProfile.findMany({
    where: {
      tenantId: ctx.tenantId,
      ...(opts.hospitalId ? { primaryHospitalId: opts.hospitalId } : {}),
      ...(opts.departmentId ? { departmentId: opts.departmentId } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { specialization: { contains: q, mode: "insensitive" } },
              { registrationNo: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      primaryHospital: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      schedules: { where: { active: true }, orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
    },
    orderBy: [{ status: "asc" }, { fullName: "asc" }],
    take: 500,
  });
}

export async function upsertDoctorSchedule(ctx: HmsCtx, raw: unknown) {
  const i = upsertDoctorScheduleSchema.parse(raw);
  await authorizeHospitalScope(db, ctx, { perm: "hms.doctor.manage", hospitalId: i.hospitalId, write: true });

  return db.$transaction(async (tx) => {
    const [doc, dept] = await Promise.all([
      tx.doctorProfile.findFirst({ where: { id: i.doctorId, tenantId: ctx.tenantId } }),
      tx.hospitalDepartment.findFirst({ where: { id: i.departmentId, hospitalId: i.hospitalId, tenantId: ctx.tenantId } }),
    ]);
    if (!doc) throw new UserError("Doctor profile not found.");
    if (!dept) throw new UserError("Department not found in selected hospital.");

    const sched = await tx.doctorSchedule.upsert({
      where: {
        doctorId_hospitalId_dayOfWeek_startTime: {
          doctorId: i.doctorId,
          hospitalId: i.hospitalId,
          dayOfWeek: i.dayOfWeek,
          startTime: i.startTime,
        },
      },
      create: {
        tenantId: ctx.tenantId,
        doctorId: i.doctorId,
        hospitalId: i.hospitalId,
        departmentId: i.departmentId,
        dayOfWeek: i.dayOfWeek,
        startTime: i.startTime,
        endTime: i.endTime,
        roomNo: i.roomNo || null,
        maxTokens: i.maxTokens,
        slotMinutes: i.slotMinutes,
        active: i.active,
      },
      update: {
        departmentId: i.departmentId,
        endTime: i.endTime,
        roomNo: i.roomNo || null,
        maxTokens: i.maxTokens,
        slotMinutes: i.slotMinutes,
        active: i.active,
      },
    });

    await writeAudit(tx, {
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      userName: ctx.userName,
      action: "Doctor OPD schedule updated",
      entity: "doctor_schedule",
      entityId: sched.id,
      detail: `Dr ${doc.fullName} · Day ${i.dayOfWeek} ${i.startTime}-${i.endTime}`,
      ip: ctx.ip ?? null,
    });

    return sched;
  });
}
