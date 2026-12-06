export type TerminologySystem = "ICD-10" | "LOINC" | "SNOMED-CT";

export type ClinicalTerm = {
  system: TerminologySystem;
  code: string;
  display: string;
  category: string;
};

export const CLINICAL_TERMINOLOGY: readonly ClinicalTerm[] = [
  // Common Hospital OPD/IPD/Emergency ICD-10 Diagnoses
  { system: "ICD-10", code: "I10", display: "Essential (primary) hypertension", category: "Cardiovascular" },
  { system: "ICD-10", code: "E11.9", display: "Type 2 diabetes mellitus without complications", category: "Endocrine" },
  { system: "ICD-10", code: "J06.9", display: "Acute upper respiratory infection, unspecified", category: "Respiratory" },
  { system: "ICD-10", code: "J18.9", display: "Pneumonia, unspecified organism", category: "Respiratory" },
  { system: "ICD-10", code: "A09", display: "Infectious gastroenteritis and colitis, unspecified", category: "Infectious" },
  { system: "ICD-10", code: "A90", display: "Dengue fever [classical dengue]", category: "Infectious" },
  { system: "ICD-10", code: "B50.9", display: "Plasmodium falciparum malaria, unspecified", category: "Infectious" },
  { system: "ICD-10", code: "I21.9", display: "Acute myocardial infarction, unspecified", category: "Cardiovascular" },
  { system: "ICD-10", code: "I63.9", display: "Cerebral infarction, unspecified", category: "Neurology" },
  { system: "ICD-10", code: "N39.0", display: "Urinary tract infection, site not specified", category: "Renal" },
  { system: "ICD-10", code: "K21.9", display: "Gastro-esophageal reflux disease without esophagitis", category: "GI" },
  { system: "ICD-10", code: "J45.909", display: "Unspecified asthma, uncomplicated", category: "Respiratory" },
  { system: "ICD-10", code: "D50.9", display: "Iron deficiency anemia, unspecified", category: "Hematology" },
  { system: "ICD-10", code: "R50.9", display: "Fever, unspecified", category: "Symptoms" },
  { system: "ICD-10", code: "S06.9", display: "Intracranial injury, unspecified (Trauma)", category: "Emergency" },
  { system: "ICD-10", code: "O80", display: "Encounter for full-term uncomplicated delivery", category: "Obstetrics" },

  // Standard LOINC Laboratory Codes
  { system: "LOINC", code: "58410-2", display: "Complete Blood Count (CBC) panel - Blood", category: "Hematology" },
  { system: "LOINC", code: "718-7", display: "Hemoglobin [Mass/volume] in Blood", category: "Hematology" },
  { system: "LOINC", code: "6690-2", display: "Leukocytes [#/volume] in Blood (WBC)", category: "Hematology" },
  { system: "LOINC", code: "777-3", display: "Platelets [#/volume] in Blood", category: "Hematology" },
  { system: "LOINC", code: "2345-7", display: "Glucose [Mass/volume] in Serum or Plasma", category: "Biochemistry" },
  { system: "LOINC", code: "4548-4", display: "Hemoglobin A1c/Hemoglobin.total in Blood", category: "Biochemistry" },
  { system: "LOINC", code: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma", category: "Renal Function" },
  { system: "LOINC", code: "3094-0", display: "Urea nitrogen [Mass/volume] in Serum or Plasma (BUN)", category: "Renal Function" },
  { system: "LOINC", code: "24326-1", display: "Electrolytes panel (Na/K/Cl) - Serum or Plasma", category: "Biochemistry" },
  { system: "LOINC", code: "24325-3", display: "Hepatic function panel (LFT) - Serum or Plasma", category: "Liver Function" },
  { system: "LOINC", code: "3016-3", display: "Thyrotropin (TSH) [Units/volume] in Serum or Plasma", category: "Endocrine" },
  { system: "LOINC", code: "10839-9", display: "Troponin I.cardiac [Mass/volume] in Serum or Plasma", category: "Cardiac" },

  // SNOMED CT Clinical Concepts
  { system: "SNOMED-CT", code: "38341003", display: "Hypertensive disorder, systemic arterial", category: "Finding" },
  { system: "SNOMED-CT", code: "44054006", display: "Diabetes mellitus type 2", category: "Finding" },
  { system: "SNOMED-CT", code: "195967001", display: "Asthma", category: "Finding" },
  { system: "SNOMED-CT", code: "91936005", display: "Allergy to penicillin", category: "Allergy" },
  { system: "SNOMED-CT", code: "763117005", display: "Finasteride / NSAID hypersensitivity check", category: "Allergy" },
  { system: "SNOMED-CT", code: "80146002", display: "Excision of appendix (Appendectomy)", category: "Procedure" },
  { system: "SNOMED-CT", code: "11429006", display: "Consultation (OPD clinical encounter)", category: "Procedure" },
  { system: "SNOMED-CT", code: "32485007", display: "Hospital admission (IPD)", category: "Encounter" },
];

export function searchClinicalTerminology(query: string, system?: TerminologySystem | "all", limit = 25): ClinicalTerm[] {
  const q = query.trim().toLowerCase();
  const filtered = CLINICAL_TERMINOLOGY.filter((item) => {
    if (system && system !== "all" && item.system !== system) return false;
    if (!q) return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.display.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
  return filtered.slice(0, Math.min(Math.max(limit, 1), 100));
}
