"use server";

import { revalidatePath } from "next/cache";
import { returningPatient } from "@/server/abdm/revisit";
import { runHms } from "@/domain/hms/next-context";
import {
  bootstrapHospitalOrg,
  createBuilding,
  createDepartment,
  createHospital,
  grantUserHospitalAccess,
  inviteHmsStaff,
  issueHmsStaffReset,
  requestBreakGlassAccess,
  reviewBreakGlassAccess,
  setHmsUserPermission,
  updateHospital,
  updateHmsStaffMember,
  upsertCustomHmsRole,
} from "@/domain/hms/org/service";
import {
  addPatientAllergy,
  addPatientMedicalHistory,
  amendMedicalHistory,
  deactivatePatientAllergy,
  findDuplicatePatients,
  grantFamilyAccess,
  grantPatientConsent,
  registerPatient,
  requestPatientMerge,
  reviewPatientMerge,
  revokeFamilyAccess,
  revokePatientConsent,
  signMedicalHistory,
  updatePatientDemographics,
} from "@/domain/hms/patient/service";
import { createClinicalDoctor, updateClinicalDoctor, upsertDoctorSchedule } from "@/domain/hms/doctor/service";

export async function bootstrapOrgAction(raw: unknown) {
  const res = await runHms((ctx) => bootstrapHospitalOrg(ctx, raw), "Hospital organization initialized.");
  if (res.ok) revalidatePath("/hms");
  return res;
}

export async function createHospitalAction(raw: unknown) {
  const res = await runHms((ctx) => createHospital(ctx, raw), "Hospital created.");
  if (res.ok) revalidatePath("/hms");
  return res;
}

export async function updateHospitalAction(hospitalId: string, raw: unknown) {
  const res = await runHms((ctx) => updateHospital(ctx, hospitalId, raw), "Hospital updated.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function inviteHmsStaffAction(raw: unknown) {
  const res = await runHms((ctx) => inviteHmsStaff(ctx, raw), "HMS staff invite created.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function issueHmsStaffResetAction(userId: string) {
  const res = await runHms((ctx) => issueHmsStaffReset(ctx, userId), "Credential reset code issued.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function updateHmsStaffAction(raw: unknown) {
  const res = await runHms((ctx) => updateHmsStaffMember(ctx, raw), "Staff member updated.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function setHmsUserPermAction(raw: unknown) {
  const res = await runHms((ctx) => setHmsUserPermission(ctx, raw), "Permission updated.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function upsertCustomHmsRoleAction(raw: unknown) {
  const res = await runHms((ctx) => upsertCustomHmsRole(ctx, raw), "HMS role saved.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function createBuildingAction(raw: unknown) {
  const res = await runHms((ctx) => createBuilding(ctx, raw), "Building added.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function createDepartmentAction(raw: unknown) {
  const res = await runHms((ctx) => createDepartment(ctx, raw), "Department created.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function grantHospitalAccessAction(raw: unknown) {
  const res = await runHms((ctx) => grantUserHospitalAccess(ctx, raw), "Hospital access updated.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function requestBreakGlassAction(raw: unknown) {
  const res = await runHms((ctx) => requestBreakGlassAccess(ctx, raw), "Emergency break-glass access granted.");
  if (res.ok) revalidatePath("/hms");
  return res;
}

export async function reviewBreakGlassAction(raw: unknown) {
  const res = await runHms((ctx) => reviewBreakGlassAccess(ctx, raw), "Break-glass event reviewed.");
  if (res.ok) revalidatePath("/hms/admin");
  return res;
}

export async function checkDuplicatePatientAction(raw: {
  fullName: string;
  phone?: string;
  dob?: string;
  abhaNumber?: string;
  employeeHealthId?: string;
  aadhaarLast4?: string;
}) {
  return runHms((ctx) => findDuplicatePatients(ctx, raw));
}

export async function returningPatientAction(raw: unknown) {
  return runHms(ctx => returningPatient(ctx, raw), "Existing UHID matched. Review the patient chart before adding a visit.");
}

export async function registerPatientAction(raw: unknown) {
  const res = await runHms((ctx) => registerPatient(ctx, raw), "Patient registered with UHID.");
  if (res.ok) revalidatePath("/hms/patients");
  return res;
}

export async function updatePatientAction(patientId: string, hospitalId: string, raw: unknown) {
  const res = await runHms((ctx) => updatePatientDemographics(ctx, patientId, hospitalId, raw), "Patient demographics updated.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function addAllergyAction(raw: unknown, patientId: string) {
  const res = await runHms((ctx) => addPatientAllergy(ctx, raw), "Allergy recorded.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function deactivateAllergyAction(allergyId: string, hospitalId: string, reason: string, patientId: string) {
  const res = await runHms((ctx) => deactivatePatientAllergy(ctx, allergyId, hospitalId, reason), "Allergy deactivated.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function addHistoryAction(raw: unknown, patientId: string) {
  const res = await runHms((ctx) => addPatientMedicalHistory(ctx, raw), "Medical history added.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function signHistoryAction(historyId: string, hospitalId: string, patientId: string) {
  const res = await runHms((ctx) => signMedicalHistory(ctx, historyId, hospitalId), "Clinical record signed.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function amendHistoryAction(raw: unknown, patientId: string) {
  const res = await runHms((ctx) => amendMedicalHistory(ctx, raw), "Signed clinical record amended (new version created).");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function grantConsentAction(raw: unknown, patientId: string) {
  const res = await runHms((ctx) => grantPatientConsent(ctx, raw), "Consent recorded.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function revokeConsentAction(raw: unknown, patientId: string) {
  const res = await runHms((ctx) => revokePatientConsent(ctx, raw), "Consent revoked.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function grantFamilyAccessAction(raw: unknown, patientId: string) {
  const res = await runHms((ctx) => grantFamilyAccess(ctx, raw), "Family access granted.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function revokeFamilyAccessAction(familyAccessId: string, hospitalId: string, patientId: string) {
  const res = await runHms((ctx) => revokeFamilyAccess(ctx, familyAccessId, hospitalId), "Family access revoked.");
  if (res.ok) revalidatePath(`/hms/patients/${patientId}`);
  return res;
}

export async function requestMergeAction(raw: unknown) {
  const res = await runHms((ctx) => requestPatientMerge(ctx, raw), "Merge request submitted for approval.");
  if (res.ok) revalidatePath("/hms/patients");
  return res;
}

export async function reviewMergeAction(raw: unknown) {
  const res = await runHms((ctx) => reviewPatientMerge(ctx, raw), "Merge request reviewed.");
  if (res.ok) revalidatePath("/hms/patients");
  return res;
}

export async function createDoctorAction(raw: unknown) {
  const res = await runHms((ctx) => createClinicalDoctor(ctx, raw), "Clinical doctor profile created.");
  if (res.ok) revalidatePath("/hms/doctors");
  return res;
}

export async function updateDoctorAction(doctorId: string, raw: unknown) {
  const res = await runHms((ctx) => updateClinicalDoctor(ctx, doctorId, raw), "Clinical doctor profile updated.");
  if (res.ok) revalidatePath("/hms/doctors");
  return res;
}

export async function upsertScheduleAction(raw: unknown) {
  const res = await runHms((ctx) => upsertDoctorSchedule(ctx, raw), "Doctor OPD schedule saved.");
  if (res.ok) revalidatePath("/hms/doctors");
  return res;
}

import {
  bookAppointment,
  cancelAppointment,
  checkInAppointment,
  getDoctorAvailableSlots,
  rescheduleAppointment,
  updateQueueTokenStatus,
} from "@/domain/hms/opd/service";
import {
  addDiagnosis,
  createClinicalReferral,
  createLabOrder,
  createPrescription,
  createRadiologyOrder,
  openEncounter,
  saveClinicalNote,
  signAndCompleteEncounter,
  signClinicalNote,
} from "@/domain/hms/encounter/service";

export async function getDoctorSlotsAction(hospitalId: string, doctorId: string, dateIso: string) {
  return runHms((ctx) => getDoctorAvailableSlots(ctx, hospitalId, doctorId, dateIso));
}

export async function bookAppointmentAction(raw: unknown) {
  const res = await runHms((ctx) => bookAppointment(ctx, raw), "OPD appointment saved.");
  if (res.ok) revalidatePath("/hms/opd");
  return res;
}

export async function checkInAppointmentAction(appointmentId: string, hospitalId: string) {
  const res = await runHms((ctx) => checkInAppointment(ctx, appointmentId, hospitalId), "Patient checked in and token issued.");
  if (res.ok) revalidatePath("/hms/opd");
  return res;
}

export async function rescheduleAppointmentAction(raw: unknown) {
  const res = await runHms((ctx) => rescheduleAppointment(ctx, raw), "Appointment rescheduled.");
  if (res.ok) revalidatePath("/hms/opd");
  return res;
}

export async function cancelAppointmentAction(raw: unknown) {
  const res = await runHms((ctx) => cancelAppointment(ctx, raw), "Appointment cancelled.");
  if (res.ok) revalidatePath("/hms/opd");
  return res;
}

export async function updateTokenStatusAction(raw: unknown) {
  const res = await runHms((ctx) => updateQueueTokenStatus(ctx, raw), "Queue token updated.");
  if (res.ok) {
    revalidatePath("/hms/opd");
    revalidatePath("/hms/opd/display");
  }
  return res;
}

export async function openEncounterAction(raw: unknown) {
  const res = await runHms((ctx) => openEncounter(ctx, raw), "Clinical encounter opened.");
  if (res.ok) {
    revalidatePath("/hms/opd");
    revalidatePath("/hms/doctor-desk");
  }
  return res;
}

export async function saveClinicalNoteAction(raw: unknown, encounterId: string) {
  const res = await runHms((ctx) => saveClinicalNote(ctx, raw), "Clinical note saved.");
  if (res.ok) revalidatePath(`/hms/doctor-desk/${encounterId}`);
  return res;
}

export async function signClinicalNoteAction(noteId: string, hospitalId: string, encounterId: string) {
  const res = await runHms((ctx) => signClinicalNote(ctx, noteId, hospitalId), "Clinical note digitally signed.");
  if (res.ok) revalidatePath(`/hms/doctor-desk/${encounterId}`);
  return res;
}

export async function addDiagnosisAction(raw: unknown, encounterId: string) {
  const res = await runHms((ctx) => addDiagnosis(ctx, raw), "Diagnosis documented.");
  if (res.ok) revalidatePath(`/hms/doctor-desk/${encounterId}`);
  return res;
}

export async function createPrescriptionAction(raw: unknown, encounterId: string) {
  const res = await runHms((ctx) => createPrescription(ctx, raw), "E-prescription created.");
  if (res.ok) revalidatePath(`/hms/doctor-desk/${encounterId}`);
  return res;
}

export async function createLabOrderAction(raw: unknown, encounterId: string) {
  const res = await runHms((ctx) => createLabOrder(ctx, raw), "Laboratory order placed.");
  if (res.ok) revalidatePath(`/hms/doctor-desk/${encounterId}`);
  return res;
}

export async function createRadiologyOrderAction(raw: unknown, encounterId: string) {
  const res = await runHms((ctx) => createRadiologyOrder(ctx, raw), "Radiology order placed.");
  if (res.ok) revalidatePath(`/hms/doctor-desk/${encounterId}`);
  return res;
}

export async function createReferralAction(raw: unknown, encounterId: string) {
  const res = await runHms((ctx) => createClinicalReferral(ctx, raw), "Clinical referral created.");
  if (res.ok) revalidatePath(`/hms/doctor-desk/${encounterId}`);
  return res;
}

export async function signEncounterAction(raw: unknown, encounterId: string) {
  const res = await runHms((ctx) => signAndCompleteEncounter(ctx, raw), "Consultation digitally signed and completed.");
  if (res.ok) {
    revalidatePath(`/hms/doctor-desk/${encounterId}`);
    revalidatePath("/hms/doctor-desk");
    revalidatePath("/hms/opd");
  }
  return res;
}

import {
  acknowledgeCriticalAlert,
  collectLabSample,
  createLabTestCatalog,
  enterLabResults,
  ingestAnalyzerPayload,
  recordLabQcRun,
  registerDirectLabOrder,
  updateLabSampleStage,
  verifyAndReleaseLabResult,
} from "@/domain/hms/lis/service";

export async function createLabTestAction(raw: unknown) {
  const res = await runHms((ctx) => createLabTestCatalog(ctx, raw), "Lab test added to catalogue.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function registerLabOrderAction(raw: unknown) {
  const res = await runHms((ctx) => registerDirectLabOrder(ctx, raw), "Laboratory order registered.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function collectLabSampleAction(raw: unknown) {
  const res = await runHms((ctx) => collectLabSample(ctx, raw), "Sample collected and barcoded.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function updateLabSampleStageAction(raw: unknown) {
  const res = await runHms((ctx) => updateLabSampleStage(ctx, raw), "Sample status updated.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function recordLabQcAction(raw: unknown) {
  const res = await runHms((ctx) => recordLabQcRun(ctx, raw), "Lab QC run recorded.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function enterLabResultsAction(raw: unknown) {
  const res = await runHms((ctx) => enterLabResults(ctx, raw), "Lab results staged for pathologist verification.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function ingestAnalyzerAction(hospitalId: string, rawMessage: string) {
  const res = await runHms((ctx) => ingestAnalyzerPayload(ctx, hospitalId, rawMessage), "Analyzer results parsed and staged.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function verifyLabResultAction(raw: unknown) {
  const res = await runHms((ctx) => verifyAndReleaseLabResult(ctx, raw), "Lab report verified and released.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

export async function acknowledgeCriticalAlertAction(raw: unknown) {
  const res = await runHms((ctx) => acknowledgeCriticalAlert(ctx, raw), "Critical value alert acknowledged.");
  if (res.ok) revalidatePath("/hms/lis");
  return res;
}

// ───────────── Phase 5: Hospital Pharmacy Integration ─────────────

import { requireCtx } from "@/server/context";
import { dispenseHospitalPrescription, upsertDrugInteractionRule } from "@/domain/hms/pharmacy/service";

export async function upsertInteractionRuleAction(raw: unknown) {
  const res = await runHms((ctx) => upsertDrugInteractionRule(ctx, raw), "Drug interaction rule saved.");
  if (res.ok) revalidatePath("/hms/pharmacy");
  return res;
}

export async function dispensePrescriptionAction(raw: unknown) {
  const res = await runHms(async (hmsCtx) => {
    const pharmacyCtx = await requireCtx();
    return dispenseHospitalPrescription(hmsCtx, pharmacyCtx, raw);
  }, "Prescription dispensed through Pharmacy FEFO & billing engine.");
  if (res.ok) {
    revalidatePath("/hms/pharmacy");
    revalidatePath("/hms/doctor-desk");
    revalidatePath("/app/sales");
    revalidatePath("/app/inventory");
  }
  return res;
}

// ───────────── Phase 6: IPD, ICU, Emergency & Nursing ─────────────

import {
  acceptShiftHandover,
  addDoctorRoundNote,
  admitIpdPatient,
  closeEmergencyVisit,
  createDietaryOrder,
  createShiftHandover,
  createWardWithBeds,
  dischargeIpdPatient,
  recordNursingEntry,
  registerEmergencyVisit,
  transferIpdBed,
  updateBedStatus,
} from "@/domain/hms/ipd/service";

export async function createWardAction(raw: unknown) {
  const res = await runHms((ctx) => createWardWithBeds(ctx, raw), "Ward and beds created.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function registerEmergencyAction(raw: unknown) {
  const res = await runHms((ctx) => registerEmergencyVisit(ctx, raw), "Emergency triage recorded.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function admitPatientAction(raw: unknown) {
  const res = await runHms((ctx) => admitIpdPatient(ctx, raw), "Patient admitted and bed assigned.");
  if (res.ok) {
    revalidatePath("/hms/ipd");
    revalidatePath("/hms/command-centre");
  }
  return res;
}

export async function transferBedAction(raw: unknown) {
  const res = await runHms((ctx) => transferIpdBed(ctx, raw), "Patient bed transfer completed.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function addDoctorRoundAction(raw: unknown) {
  const res = await runHms((ctx) => addDoctorRoundNote(ctx, raw), "Doctor round note recorded.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function recordNursingAction(raw: unknown) {
  const res = await runHms((ctx) => recordNursingEntry(ctx, raw), "Nursing record saved.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function dischargePatientAction(raw: unknown) {
  const res = await runHms((ctx) => dischargeIpdPatient(ctx, raw), "Patient discharge updated.");
  if (res.ok) {
    revalidatePath("/hms/ipd");
    revalidatePath("/hms/command-centre");
  }
  return res;
}

export async function updateBedStatusAction(
  hospitalId: string,
  bedId: string,
  status: "available" | "cleaning" | "maintenance" | "reserved" | "isolated",
) {
  const res = await runHms((ctx) => updateBedStatus(ctx, hospitalId, bedId, status), "Bed status updated.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function createDietaryOrderAction(raw: unknown) {
  const res = await runHms((ctx) => createDietaryOrder(ctx, raw), "Inpatient dietary order prescribed.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function createShiftHandoverAction(raw: unknown) {
  const res = await runHms((ctx) => createShiftHandover(ctx, raw), "ISBAR shift handover recorded.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function acceptShiftHandoverAction(hospitalId: string, handoverId: string) {
  const res = await runHms((ctx) => acceptShiftHandover(ctx, hospitalId, handoverId), "Shift handover accepted.");
  if (res.ok) revalidatePath("/hms/ipd");
  return res;
}

export async function closeEmergencyVisitAction(raw: unknown) {
  const res = await runHms((ctx) => closeEmergencyVisit(ctx, raw), "Emergency visit disposition updated.");
  if (res.ok) {
    revalidatePath("/hms/ipd");
    revalidatePath("/hms/command-centre");
  }
  return res;
}

// ───────────── Phase 7: Radiology (RIS/PACS), OT & Blood Bank ─────────────

import {
  collectBloodUnit,
  createOtRoom,
  createRadiologyOrderAndStudy,
  crossmatchAndIssueBlood,
  recordTransfusionReaction,
  registerBloodDonor,
  reportRadiologyStudy,
  scheduleOtSurgery,
  screenBloodUnit,
  updateOtProgress,
} from "@/domain/hms/clinical-ops/service";

export async function createRisOrderAction(raw: unknown) {
  const res = await runHms((ctx) => createRadiologyOrderAndStudy(ctx, raw), "Radiology order & DICOM study scheduled.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function reportRisStudyAction(raw: unknown) {
  const res = await runHms((ctx) => reportRadiologyStudy(ctx, raw), "Radiology report saved.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function createOtRoomAction(raw: unknown) {
  const res = await runHms((ctx) => createOtRoom(ctx, raw), "OT suite added.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function scheduleOtAction(raw: unknown) {
  const res = await runHms((ctx) => scheduleOtSurgery(ctx, raw), "Surgery scheduled in OT.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function updateOtProgressAction(raw: unknown) {
  const res = await runHms((ctx) => updateOtProgress(ctx, raw), "OT checklist/progress updated.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function registerDonorAction(raw: unknown) {
  const res = await runHms((ctx) => registerBloodDonor(ctx, raw), "Blood donor registered.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function collectBloodUnitAction(raw: unknown) {
  const res = await runHms((ctx) => collectBloodUnit(ctx, raw), "Blood unit collected into quarantine.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function screenBloodUnitAction(raw: unknown) {
  const res = await runHms((ctx) => screenBloodUnit(ctx, raw), "Blood unit screening recorded.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function issueBloodUnitAction(raw: unknown) {
  const res = await runHms((ctx) => crossmatchAndIssueBlood(ctx, raw), "Blood unit crossmatched & issued.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

export async function recordTransfusionReactionAction(raw: unknown) {
  const res = await runHms((ctx) => recordTransfusionReaction(ctx, raw), "Transfusion reaction observation recorded.");
  if (res.ok) revalidatePath("/hms/clinical-ops");
  return res;
}

// ───────────── Phase 8: Billing, Insurance & Beneficiaries ─────────────

import {
  confirmHospitalRazorpayPayment,
  createBeneficiaryCategoryRule,
  createHospitalInvoice,
  createHospitalRazorpayOrder,
  createOrUpdateInsuranceClaim,
  createServiceItem,
  createTariffPlan,
  issueReferralAuthorization,
  recordHospitalPayment,
  registerEmployeeBeneficiary,
  updateInsuranceClaimStatus,
} from "@/domain/hms/billing/service";

export async function createTariffPlanAction(raw: unknown) {
  const res = await runHms((ctx) => createTariffPlan(ctx, raw), "Tariff plan saved.");
  if (res.ok) revalidatePath("/hms/billing");
  return res;
}

export async function createServiceItemAction(raw: unknown) {
  const res = await runHms((ctx) => createServiceItem(ctx, raw), "Service tariff item added.");
  if (res.ok) revalidatePath("/hms/billing");
  return res;
}

export async function createBeneficiaryRuleAction(raw: unknown) {
  const res = await runHms((ctx) => createBeneficiaryCategoryRule(ctx, raw), "Beneficiary eligibility rule saved.");
  if (res.ok) revalidatePath("/hms/billing");
  return res;
}

export async function registerBeneficiaryAction(raw: unknown) {
  const res = await runHms((ctx) => registerEmployeeBeneficiary(ctx, raw), "Beneficiary registered.");
  if (res.ok) revalidatePath("/hms/billing");
  return res;
}

export async function issueReferralAuthAction(raw: unknown) {
  const res = await runHms((ctx) => issueReferralAuthorization(ctx, raw), "Referral authorization approved.");
  if (res.ok) revalidatePath("/hms/billing");
  return res;
}

export async function createHospitalInvoiceAction(raw: unknown) {
  const res = await runHms((ctx) => createHospitalInvoice(ctx, raw), "Hospital invoice finalized.");
  if (res.ok) {
    revalidatePath("/hms/billing");
    revalidatePath("/hms/command-centre");
  }
  return res;
}

export async function recordHospitalPaymentAction(raw: unknown) {
  const res = await runHms((ctx) => recordHospitalPayment(ctx, raw), "Payment receipt posted.");
  if (res.ok) {
    revalidatePath("/hms/billing");
    revalidatePath("/hms/command-centre");
  }
  return res;
}

export async function createHospitalRzpOrderAction(hospitalId: string, invoiceId: string) {
  return runHms((ctx) => createHospitalRazorpayOrder(ctx, hospitalId, invoiceId), "Razorpay order created.");
}

export async function confirmHospitalRzpOrderAction(raw: {
  hospitalId: string;
  invoiceId: string;
  orderId: string;
  paymentId: string;
  signature: string;
}) {
  const res = await runHms((ctx) => confirmHospitalRazorpayPayment(ctx, raw), "Online payment verified & settled.");
  if (res.ok) {
    revalidatePath("/hms/billing");
    revalidatePath("/hms/command-centre");
  }
  return res;
}

export async function createInsuranceClaimAction(raw: unknown) {
  const res = await runHms((ctx) => createOrUpdateInsuranceClaim(ctx, raw), "TPA claim submitted.");
  if (res.ok) revalidatePath("/hms/billing");
  return res;
}

export async function updateClaimStatusAction(raw: unknown) {
  const res = await runHms((ctx) => updateInsuranceClaimStatus(ctx, raw), "TPA claim status updated.");
  if (res.ok) revalidatePath("/hms/billing");
  return res;
}

// ───────────── Phase 9: HRMS Roster, Non-Pharma Stores & Services ─────────────

import {
  completeServiceTicket,
  createHospitalServiceTicket,
  filePatientGrievance,
  receiveStoreStock,
  recordBirthOrDeath,
  resolvePatientGrievance,
  upsertStaffRoster,
} from "@/domain/hms/operations/service";

export async function upsertStaffRosterAction(raw: unknown) {
  const res = await runHms((ctx) => upsertStaffRoster(ctx, raw), "Hospital staff roster updated.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

export async function receiveStoreStockAction(raw: unknown) {
  const res = await runHms((ctx) => receiveStoreStock(ctx, raw), "Store inventory updated.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

export async function createServiceTicketAction(raw: unknown) {
  const res = await runHms((ctx) => createHospitalServiceTicket(ctx, raw), "Hospital service request logged.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

export async function completeServiceTicketAction(hospitalId: string, ticketId: string, nextStatus: "in_progress" | "completed" | "closed") {
  const res = await runHms((ctx) => completeServiceTicket(ctx, hospitalId, ticketId, nextStatus), "Service ticket updated.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

export async function recordBirthDeathAction(raw: unknown) {
  const res = await runHms((ctx) => recordBirthOrDeath(ctx, raw), "MRD birth/death record filed.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

export async function fileGrievanceAction(raw: unknown) {
  const res = await runHms((ctx) => filePatientGrievance(ctx, raw), "Patient grievance registered.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

export async function resolveGrievanceAction(hospitalId: string, grievanceId: string, notes: string) {
  const res = await runHms((ctx) => resolvePatientGrievance(ctx, hospitalId, grievanceId, notes), "Grievance marked resolved.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

import { completeCssdCycle, createCssdCycle } from "@/domain/hms/operations/service";

export async function createCssdCycleAction(raw: unknown) {
  const res = await runHms((ctx) => createCssdCycle(ctx, raw), "CSSD sterilization cycle started.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

export async function completeCssdCycleAction(raw: unknown) {
  const res = await runHms((ctx) => completeCssdCycle(ctx, raw), "CSSD cycle status updated.");
  if (res.ok) revalidatePath("/hms/services");
  return res;
}

// ───────────── Phase 10 & 12: AI Orchestration & Hybrid Sync ─────────────

import { runHmsAiAssist } from "@/domain/hms/ai/service";
import { processHmsOutboxQueue } from "@/domain/hms/command/service";
import { convertPreRegistrationToOpd } from "@/domain/hms/preregistration/service";
import { flushHospitalNotifications } from "@/domain/hms/notifications";
import { pushSyncBatch, registerSyncNode } from "@/domain/hms/sync/service";

export async function runHmsAiAssistAction(raw: unknown) {
  const res = await runHms((ctx) => runHmsAiAssist(ctx, raw), "AI assistance draft generated (requires clinician verification).");
  if (res.ok) revalidatePath("/hms/command-centre");
  return res;
}

export async function flushHmsOutboxAction() {
  const res = await runHms((ctx) => processHmsOutboxQueue(ctx), "Outbox queue processed.");
  if (res.ok) revalidatePath("/hms/command-centre");
  return res;
}

export async function flushHmsNotificationsAction(hospitalId: string) {
  const res = await runHms((ctx) => flushHospitalNotifications(ctx, hospitalId), "Queued notifications processed.");
  if (res.ok) revalidatePath("/hms/command-centre");
  return res;
}

export async function registerSyncNodeAction(raw: unknown) {
  const res = await runHms((ctx) => registerSyncNode(ctx, raw), "Hybrid sync node registered.");
  if (res.ok) revalidatePath("/hms/command-centre");
  return res;
}

export async function pushSyncBatchAction(raw: unknown) {
  const res = await runHms((ctx) => pushSyncBatch(ctx, raw), "Hybrid sync batch processed.");
  if (res.ok) revalidatePath("/hms/command-centre");
  return res;
}

export async function convertPreRegistrationAction(raw: unknown) {
  const res = await runHms(
    (ctx) => convertPreRegistrationToOpd(ctx, raw),
    "Pre-registration converted to Patient UHID & OPD Queue Token.",
  );
  if (res.ok) {
    revalidatePath("/hms/opd");
    revalidatePath("/hms/opd/display");
    revalidatePath("/hms/patients");
  }
  return res;
}
