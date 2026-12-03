import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/server/db";
import { toHmsCtx, type HmsCtx } from "@/domain/hms/context";
import { bootstrapHospitalOrg } from "@/domain/hms/org/service";
import { addPatientAllergy, registerPatient } from "@/domain/hms/patient/service";
import { createClinicalDoctor, upsertDoctorSchedule } from "@/domain/hms/doctor/service";
import {
  bookAppointment,
  cancelAppointment,
  checkInAppointment,
  getDoctorAvailableSlots,
  listOpdQueue,
  rescheduleAppointment,
  updateQueueTokenStatus,
} from "@/domain/hms/opd/service";
import {
  addDiagnosis,
  createClinicalReferral,
  createLabOrder,
  createPrescription,
  createRadiologyOrder,
  getEncounterDetail,
  openEncounter,
  saveClinicalNote,
  signAndCompleteEncounter,
  signClinicalNote,
} from "@/domain/hms/encounter/service";
import { todayISO } from "@/lib/dates";
import { ctxFor, makePharmacy, resetDb } from "./helpers";

describe("Medoro HMS Phase 3 OPD & Doctor Desk integration", () => {
  let ownerHms: HmsCtx;
  let hospitalId: string;
  let deptId: string;
  let doctorId: string;
  let patientId: string;

  beforeAll(async () => {
    await resetDb();
    await makePharmacy();
    ownerHms = toHmsCtx(await ctxFor("Owner"));

    const { hospital } = await bootstrapHospitalOrg(ownerHms, {
      orgCode: "OPD",
      orgName: "OPD Test Hospital",
      firstHospital: { code: "MAIN", name: "Main Campus", bedCapacity: 500 },
    });
    hospitalId = hospital.id;
    const dept = await db.hospitalDepartment.findFirstOrThrow({ where: { hospitalId, code: "GEN-MED" } });
    deptId = dept.id;

    const doc = await createClinicalDoctor(ownerHms, {
      primaryHospitalId: hospitalId,
      departmentId: deptId,
      fullName: "Rohan Mehta",
      qualification: "MBBS, MD",
      specialization: "General Medicine",
      registrationNo: "REG-OPD-101",
      consultationFeeRupees: 400,
      followUpFeeRupees: 200,
    });
    doctorId = doc.id;

    const today = todayISO();
    const dow = new Date(`${today}T00:00:00.000Z`).getUTCDay();
    await upsertDoctorSchedule(ownerHms, {
      doctorId,
      hospitalId,
      departmentId: deptId,
      dayOfWeek: dow,
      startTime: "09:00",
      endTime: "12:00",
      roomNo: "OPD-12",
      slotMinutes: 15,
    });

    const pat = await registerPatient(ownerHms, {
      hospitalId,
      firstName: "Kavita",
      lastName: "Das",
      phone: "9811122233",
      gender: "female",
      bloodGroup: "B+",
    });
    patientId = pat.id;

    await addPatientAllergy(ownerHms, {
      patientId,
      hospitalId,
      allergenType: "drug",
      allergenName: "Penicillin",
      severity: "severe",
    });
  });

  it("handles online booking, slot clash prevention, rescheduling, check-in, priority queue & cancellation", async () => {
    const today = todayISO();
    const slotsBefore = await getDoctorAvailableSlots(ownerHms, hospitalId, doctorId, today);
    expect(slotsBefore.length).toBe(12);

    const { appointment: apt1 } = await bookAppointment(ownerHms, {
      hospitalId,
      departmentId: deptId,
      doctorId,
      patientId,
      appointmentDate: today,
      slotStartTime: "09:00",
      slotEndTime: "09:15",
      bookingSource: "online",
      chiefComplaint: "Persistent fever",
    });
    expect(apt1.status).toBe("booked");

    // Double-booking same slot must fail
    await expect(
      bookAppointment(ownerHms, {
        hospitalId,
        departmentId: deptId,
        doctorId,
        patientId,
        appointmentDate: today,
        slotStartTime: "09:00",
        bookingSource: "online",
      }),
    ).rejects.toThrow(/already booked/i);

    const resched = await rescheduleAppointment(ownerHms, {
      appointmentId: apt1.id,
      hospitalId,
      appointmentDate: today,
      slotStartTime: "09:30",
      slotEndTime: "09:45",
      version: apt1.version,
    });
    expect(resched.slotStartTime).toBe("09:30");

    const token1 = await checkInAppointment(ownerHms, apt1.id, hospitalId);
    expect(token1.tokenNo).toBe("GEN-MED-001");
    expect(token1.roomNo).toBe("OPD-12");

    // Walk-in senior citizen priority token should rank ahead of normal
    const { appointment: apt2, token: token2 } = await bookAppointment(ownerHms, {
      hospitalId,
      departmentId: deptId,
      doctorId,
      patientId,
      appointmentDate: today,
      bookingSource: "walk_in",
      priority: "senior_citizen",
    });
    expect(token2?.priorityRank).toBe(3);

    const queue = await listOpdQueue(ownerHms, { hospitalId, dateIso: today });
    expect(queue.liveQueue[0].id).toBe(token2!.id);

    await updateQueueTokenStatus(ownerHms, { tokenId: token1.id, hospitalId, status: "called" });
    await cancelAppointment(ownerHms, { appointmentId: apt2.id, hospitalId, reason: "Patient left early" });
  });

  it("runs complete Doctor Desk encounter: SOAP note, immutability, diagnosis, allergy-checked Rx, lab/rad orders, referral & sign", async () => {
    const today = todayISO();
    const { appointment } = await bookAppointment(ownerHms, {
      hospitalId,
      departmentId: deptId,
      doctorId,
      patientId,
      appointmentDate: today,
      bookingSource: "walk_in",
      chiefComplaint: "Cough and fever",
    });

    const enc = await openEncounter(ownerHms, {
      hospitalId,
      departmentId: deptId,
      doctorId,
      patientId,
      appointmentId: appointment.id,
    });

    const n1 = await saveClinicalNote(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      subjective: "High fever for 3 days",
      objective: "Temp 38.6 C, SpO2 98%",
      assessment: "Acute URI",
      plan: "Antipyretics + CBC",
      vitalsTempC: 38.6,
      vitalsSpo2: 98,
    });

    const signedN1 = await signClinicalNote(ownerHms, n1.id, hospitalId);
    expect(signedN1.isSigned).toBe(true);

    // Database trigger must block silent mutation of signed clinical note
    await expect(
      db.clinicalNoteVersion.update({ where: { id: signedN1.id }, data: { subjective: "Tampered" } }),
    ).rejects.toThrow(/append-only/i);

    // Legitimate amendment creates v2
    const n2 = await saveClinicalNote(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      subjective: "High fever for 3 days with mild cough",
      amendmentReason: "Added cough detail",
    });
    expect(n2.version).toBe(2);
    expect(n2.supersedesId).toBe(signedN1.id);

    await addDiagnosis(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      icdCode: "J06.9",
      description: "Acute upper respiratory infection",
      diagnosisType: "final",
      isPrimary: true,
    });

    const rx = await createPrescription(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      signNow: true,
      lines: [
        {
          medicineName: "Penicillin G 500mg",
          genericName: "Penicillin",
          dosage: "1 tab",
          frequency: "1-0-1",
          durationDays: 5,
          quantity: 10,
        },
      ],
    });
    expect(rx.allergyWarnings).toHaveLength(1);
    expect(rx.status).toBe("sent_to_pharmacy");

    const lab = await createLabOrder(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      testCode: "CBC",
      testName: "Complete Blood Count",
      priority: "urgent",
    });
    expect(lab.orderNo).toMatch(/^LAB-/);

    const rad = await createRadiologyOrder(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      modality: "xray",
      studyName: "Chest X-Ray PA",
    });
    expect(rad.orderNo).toMatch(/^RAD-/);

    await createClinicalReferral(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      referralType: "internal",
      toHospitalId: hospitalId,
      toDepartmentId: deptId,
      reason: "Pulmonary review if fever persists",
    });

    const completed = await signAndCompleteEncounter(ownerHms, {
      encounterId: enc.id,
      hospitalId,
      followUpDate: today,
      followUpNotes: "Review with CBC report",
    });
    expect(completed.status).toBe("signed");
    expect(completed.signatureHash).toHaveLength(64);

    const detail = await getEncounterDetail(ownerHms, enc.id);
    expect(detail.notes).toHaveLength(2);
    expect(detail.diagnoses).toHaveLength(1);
    expect(detail.prescriptions).toHaveLength(1);
    expect(detail.labOrders).toHaveLength(1);
    expect(detail.radiologyOrders).toHaveLength(1);
    expect(detail.referrals).toHaveLength(1);
  });
});
