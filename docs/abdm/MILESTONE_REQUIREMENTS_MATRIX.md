# ABDM milestone requirements matrix

The links below open the public HIE-CM v3 test steps and API mappings. The markings are from the public UI test catalogue. Applicability to either private product remains subject to its portal checklist. No case has a verified official review result, transaction ID or screenshot. Every cell describes local development only.

| Product | M1 | M2 | M3 |
| --- | --- | --- | --- |
| Medoro Pharmacy · APP-2026-17570 | Customer verification via Parties, mobile account selection by number, local withdrawal | Confirm HIP applicability and prescription scope. Exclude ordinary sales | Confirm HIU applicability and professional role |
| Medoro HMS · APP-2026-17569 | Patient chart verification, local withdrawal and registration fields | Prescription draft and synthetic reference linking | Synthetic consent workflow only |

The owner reports M1 open for both products. M2 and M3 await prerequisites. For each case, capture the product, sandbox facility, build, expected and observed result, redacted request ID, timestamp, evidence location and portal decision separately. See [sandbox testing](SANDBOX_TEST_REPORT.md) for local coverage and dependencies.

## M1 · 100 public cases

| Case | Public marking | Requirement | Pharmacy | HMS |
| --- | --- | --- | --- | --- |
| [CRT_ABHA_101](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_101) | Mandatory | Create ABHA Option | In development | In development |
| [CRT_ABHA_104](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_104) | Mandatory | Aadhaar Collection and Error Handling | Not started | Not started |
| [CRT_ABHA_102](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_102) | Mandatory | Consent collection | In development | In development |
| [CRT_ABHA_103](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_103) | Optional | Consent collection should be multilingual | Not started | Not started |
| [CRT_ABHA_105](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_105) | Mandatory | Aadhaar OTP Collection | In development | In development |
| [CRT_ABHA_106](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_106) | Mandatory | Resend OTP | Simulated tests only | Simulated tests only |
| [CRT_ABHA_107](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_107) | Mandatory | OTP based Aadhaar Authentication | In development | In development |
| [CRT_ABHA_108](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_108) | Mandatory | Communication Mobile Number Verification – I | In development | In development |
| [CRT_ABHA_109](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_109) | Mandatory | Communication Mobile Number verification-II | In development | In development |
| [CRT_ABHA_112](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_112) | Mandatory for Private /Government (Optional only if integrated program using demo auth as they have default ABHA address generated) | Suggested ABHA Address | Simulated tests only | Simulated tests only |
| [CRT_ABHA_113](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_113) | Mandatory | Display of ABHA Number | In development | In development |
| [CRT_ABHA_114](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_114) | Mandatory for Private | View and Download ABHA details. (If integrators is generating ABHA card) | Not started | Not started |
| [CRT_ABHA_115](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_115) | Government: CRT_ABHA_114 or CRT_ABHA_115 is mandatory. Private: optional. | View and Download ABHA details. (If integrators is not generating ABHA card) | Not started | Not started |
| [CRT_ABHA_116](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_116) | Mandatory | Returning patient | Not started | Verified revisit lookup - simulated only |
| [CRT_ABHA_101_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_101_fa) | Optional | Create ABHA Option using Face Auth | Not started | Not started |
| [CRT_ABHA_102_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_102_fa) | Optional | Aadhaar Collection and Error Handling | Not started | Not started |
| [CRT_ABHA_103_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_103_fa) | Optional | Consent Collection | Not started | Not started |
| [CRT_ABHA_104_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_104_fa) | Optional | Consent Collection should be Multilingual | Not started | Not started |
| [CRT_ABHA_105_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_105_fa) | Optional | Generate Face Auth QR Code after Aadhaar Entry | Not started | Not started |
| [CRT_ABHA_106_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_106_fa) | Optional | Scan Face Auth QR Code using ABHA App | Not started | Not started |
| [CRT_ABHA_107_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_107_fa) | Optional | Redirect for ABHA Face RD App Installation | Not started | Not started |
| [CRT_ABHA_108_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_108_fa) | Optional | Successful Aadhaar Face Authentication | Not started | Not started |
| [CRT_ABHA_109_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_109_fa) | Optional | Face Authentication Failure / PID Error Handling | Not started | Not started |
| [CRT_ABHA_110_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_110_fa) | Optional | Communication Mobile Number Collection after Face Auth | Not started | Not started |
| [CRT_ABHA_111_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_111_fa) | Optional | Communication Mobile Number OTP Collection | Not started | Not started |
| [CRT_ABHA_112_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_112_fa) | Optional | Resend OTP for Communication Mobile Number | Simulated tests only | Simulated tests only |
| [CRT_ABHA_113_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_113_fa) | Optional | Suggested ABHA Address | Not started | Not started |
| [CRT_ABHA_114_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_114_fa) | Optional | Display of Created ABHA Number | Not started | Not started |
| [CRT_ABHA_115_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_115_fa) | Optional | View and Download ABHA Card (If Integrator is Generating ABHA Card) | Not started | Not started |
| [CRT_ABHA_116_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_116_fa) | Optional | View ABHA Details if Integrator is not Generating ABHA Card | Not started | Not started |
| [CRT_ABHA_117_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_117_fa) | Optional | Returning Patient / Revisit Handling | Not started | Not started |
| [CRT_ABHA_201](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_201) | Optional | Create ABHA Option | Not started | Not started |
| [CRT_ABHA_204](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_204) | Optional | Aadhaar Collection and Error Handling | Not started | Not started |
| [CRT_ABHA_202](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_202) | Optional | Consent collection | Not started | Not started |
| [CRT_ABHA_203](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_203) | Optional | Consent collection should be multilingual | Not started | Not started |
| [CRT_ABHA_205](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_205) | Optional | Biometric based Aadhaar Authentication | Not started | Not started |
| [CRT_ABHA_206](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_206) | Optional | Communication Mobile Number Verification – I | Not started | Not started |
| [CRT_ABHA_207](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_207) | Optional | Communication Mobile Number verification-II | Not started | Not started |
| [CRT_ABHA_208](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_208) | Optional | Suggested ABHA Address | Not started | Not started |
| [CRT_ABHA_209](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_209) | Optional | Display of ABHA Number | Not started | Not started |
| [CRT_ABHA_210](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_210) | Optional | View and Download ABHA details. (If integrators is generating ABHA card) | Not started | Not started |
| [CRT_ABHA_211](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_211) | Optional | View and Download ABHA details. (If integrators is not generating ABHA card) | Not started | Not started |
| [CRT_ABHA_301](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_301) | Mandatory | Create ABHA Option | Not started | Not started |
| [CRT_ABHA_302](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_302) | Mandatory | Consent collection | Not started | Not started |
| [CRT_ABHA_303](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_303) | Optional | Consent collection should be multilingual | Not started | Not started |
| [CRT_ABHA_304](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_304) | Mandatory | Aadhaar Collection and Error Handling | Not started | Not started |
| [CRT_ABHA_305](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_305) | Mandatory | Demographic Information Based Authentication | Not started | Not started |
| [CRT_ABHA_306](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_306) | Mandatory | Profile Completion | Not started | Not started |
| [CRT_ABHA_307](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_307) | Mandatory | Display of ABHA Number | Not started | Not started |
| [CRT_ABHA_308](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_308) | Mandatory | View and Download ABHA details. (If integrators is generating ABHA card) | Not started | Not started |
| [CRT_ABHA_309](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_309) | Government: CRT_ABHA_308 or CRT_ABHA_309 is mandatory. Private: optional. | View and Download ABHA details. (If integrators is not generating ABHA card) | Not started | Not started |
| [CRT_ABHA_401](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_401) | Optional | Create ABHA Option | Not started | Not started |
| [CRT_ABHA_402](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_402) | Optional | Consent Collection | Not started | Not started |
| [CRT_ABHA_403](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_403) | Optional | Communication Mobile Number | Not started | Not started |
| [CRT_ABHA_404](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_404) | Optional | Mobile Number Verification | Not started | Not started |
| [CRT_ABHA_405](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_405) | Optional | Document Verification | Not started | Not started |
| [CRT_ABHA_406](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_406) | Optional | Document Upload | Not started | Not started |
| [CRT_ABHA_407](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_407) | Optional | Manual Verification and ABHA Creation | Not started | Not started |
| [CRT_ABHA_408](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_408) | Optional | Display of ABHA Number | Not started | Not started |
| [CRT_ABHA_410](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_410) | Optional | View and Download ABHA details (If integrators is generating ABHA card) | Not started | Not started |
| [CRT_ABHA_411](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#crt_abha_411) | Optional | View and Download ABHA details (If integrators is not generating ABHA card) | Not started | Not started |
| [VRFY_ABHA_101](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_101) | Mandatory | ABHA Number Verification using Aadhaar OTP | In development | In development |
| [VRFY_ABHA_201](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_201) | Mandatory | ABHA Number Verification using Mobile OTP (ABHA Linked Mobile Number) | In development | In development |
| [VRFY_ABHA_102](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_102) | Mandatory | ABHA Address Verification using Aadhaar OTP | In development | In development |
| [VRFY_ABHA_202](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_202) | Mandatory | ABHA address Verification using Mobile OTP (ABHA Linked Mobile Number) | In development | In development |
| [VRFY_ABHA_301](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_301) | Mandatory | Validate Communication Mobile Number Input | In development | In development |
| [VRFY_ABHA_302](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_302) | Mandatory | Fetch Associated ABHA Profiles Using Communication Mobile Number | Not started | Not started |
| [VRFY_ABHA_303](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_303) | Mandatory | No ABHA Profile Linked with Communication Mobile Number | Not started | Not started |
| [VRFY_ABHA_304](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_304) | Mandatory | Select Required ABHA Profile and Trigger OTP | Not started | Not started |
| [VRFY_ABHA_305](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_305) | Mandatory | Verify OTP and Open Selected ABHA Profile | In development | In development |
| [VRFY_ABHA_306](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_306) | Mandatory | Auto-populate ABHA Profile Details in HMIS Registration Form | Not started | Not started |
| [VRFY_ABHA_307](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_307) | Mandatory | Incorrect OTP Handling | Not started | Not started |
| [VRFY_ABHA_308](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_308) | Mandatory | Selected ABHA Profile Already Linked in HMIS | In development | In development |
| [VRFY_ABHA_301_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_301_fa) | Optional | Validate Communication Mobile Number Input | Not started | Not started |
| [VRFY_ABHA_302_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_302_fa) | Optional | Fetch Associated ABHA Profiles Using Communication Mobile Number | Not started | Not started |
| [VRFY_ABHA_303_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_303_fa) | Optional | No ABHA Profile Linked with Communication Mobile Number | Not started | Not started |
| [VRFY_ABHA_304_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_304_fa) | Optional | Select Required ABHA Profile and Generate Face Auth QR Code | Not started | Not started |
| [VRFY_ABHA_305_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_305_fa) | Optional | Scan Face Authentication QR Code using ABHA App | Not started | Not started |
| [VRFY_ABHA_306_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_306_fa) | Optional | Redirect for ABHA Face RD App Installation | Not started | Not started |
| [VRFY_ABHA_307_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_307_fa) | Optional | Successful Face Authentication through ABHA Face RD App | Not started | Not started |
| [VRFY_ABHA_308_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_308_fa) | Optional | Fetch Selected ABHA Profile Details after Successful Face Authentication | Not started | Not started |
| [VRFY_ABHA_309_FA](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_309_fa) | Optional | Face Authentication Failure / PID Error Handling | Not started | Not started |
| [VRFY_ABHA_601](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_601) | Optional | ABHA Retrieval Using Communication Mobile OTP | Not started | Not started |
| [VRFY_ABHA_602](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_602) | Optional | ABHA Retrieval – No ABHA Linked to Communication Mobile Number | Not started | Not started |
| [VRFY_ABHA_603](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_603) | Optional | ABHA Details Exist for Communication Mobile Number | Not started | Not started |
| [VRFY_ABHA_701](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_701) | Optional | Retrieve benefit programs linked to an ABHA number | Not started | Not started |
| [VRFY_ABHA_401](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_401) | Mandatory | Fetch ABHA Details Using Aadhaar Number | Not started | Not started |
| [VRFY_ABHA_402](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_402) | Mandatory | Incorrect OTP | Not started | Not started |
| [VRFY_ABHA_403](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_403) | Mandatory | ABHA Details Not Found for Aadhaar Number | Not started | Not started |
| [VRFY_ABHA_404](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_404) | Mandatory | ABHA Details Exist for Aadhaar Number | Not started | Not started |
| [VRFY_ABHA_405](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_405) | Mandatory | Resend OTP Functionality | Simulated tests only | Simulated tests only |
| [VRFY_ABHA_801](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_801) | Optional | Fetch ABHA Details Using Aadhaar Number | Not started | Not started |
| [VRFY_ABHA_802](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_802) | Optional | Biometric based Aadhaar Authentication | Not started | Not started |
| [VRFY_ABHA_803](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_803) | Optional | ABHA Details Not Found for Aadhaar Number | Not started | Not started |
| [VRFY_ABHA_804](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_804) | Optional | ABHA Details Exist for Aadhaar Number | Not started | Not started |
| [PROF_ABHA_601](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#prof_abha_601) | Optional | Mobile Update | Not started | Not started |
| [VRFY_ABHA_501](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#vrfy_abha_501) | Optional | Reading ABHA Profile Info using ABHA QR Code | Not started | In development |
| [TAGGING_UNIQUEPATIENTID_UNIQUEABHANUMBER](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#tagging_uniquepatientid_uniqueabhanumber) | Mandatory | Verify one ABHA Number is linked to the unique patient ID in HMIS | In development | In development |
| [SHARE_PATIENT_PROFILE_701](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#share_patient_profile_701) | Mandatory | Share Patient Profile | Not started | Local decision tests only |
| [SHARE_PATIENT_PROFILE_702](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m1#share_patient_profile_702) | Mandatory | Returing patient | Not started | Local decision tests only |

## M2 · 13 public cases

| Case | Public marking | Requirement | Pharmacy | HMS |
| --- | --- | --- | --- | --- |
| [Health_RECORD_CREATION_101](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#health_record_creation_101) | Mandatory | Creation of Health Records | Not started | In development |
| [HIP_INTI_LINK_504](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#hip_inti_link_504) | Mandatory | Generate Link Token | Not started | Not started |
| [HIP_INTI_LINK_505](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#hip_inti_link_505) | Mandatory | Linking of Health Records | Not started | Not started |
| [HIP_INTI_LINK_506](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#hip_inti_link_506) | Mandatory | Pull Records | Not started | Not started |
| [USER_INIT_LINK_601](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#user_init_link_601) | Mandatory | Login into PHR App | Not started | Not started |
| [USER_INIT_LINK_602](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#user_init_link_602) | Mandatory | Search for Facility/ HIP | Not started | Not started |
| [USER_INIT_LINK_603](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#user_init_link_603) | Mandatory | Share User Profile Details with HIP | Not started | Not started |
| [USER_INIT_LINK_606](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#user_init_link_606) | Mandatory | Validate Request | Not started | Not started |
| [USER_INIT_LINK_604](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#user_init_link_604) | Mandatory | Fetch Health Records | Not started | Not started |
| [USER_INIT_LINK_605](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#user_init_link_605) | Mandatory | Provide Consent for Health Record Linking | Not started | Not started |
| [USER_INIT_LINK_607](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#user_init_link_607) | Mandatory | Pull Records | Not started | Not started |
| [HIP_INIT_NOTIFY_HIECM](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#hip_init_notify_hiecm) | Mandatory | Sending Notification to Patient with Deep Link | Not started | Not started |
| [HIP_INIT_SHARE_CARECONTEXT](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m2#hip_init_share_carecontext) | Mandatory | HIP must share health records associated with care context on request | Not started | Not started |

## M3 · 16 public cases

| Case | Public marking | Requirement | Pharmacy | HMS |
| --- | --- | --- | --- | --- |
| [HIU_FLOW_102](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_102) | Mandatory | Consent Request Initiation | In development | In development |
| [HIU_FLOW_103](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_103) | Mandatory | Notification to PHR | Not started | Not started |
| [HIU_FLOW_104](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_104) | Mandatory | Listing of Consent Requests | Not started | Not started |
| [HIU_FLOW_105](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_105) | Mandatory | Consent Request is Denied | Not started | Not started |
| [HIU_FLOW_106](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_106) | Mandatory | Consent Request is Granted | Not started | Not started |
| [HIU_FLOW_107](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_107) | Mandatory for private | HIU_FLOW_107 | Not started | Not started |
| [HIU_FLOW_108](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_108) | Mandatory for private | HIU_FLOW_108 | Not started | Not started |
| [HIU_FLOW_109](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_109) | Mandatory for private | HIU_FLOW_109 | Not started | Not started |
| [HIU_FLOW_110](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_110) | Mandatory for private | HIU_FLOW_110 | Not started | Not started |
| [HIU_FLOW_111](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_111) | Mandatory for private | HIU_FLOW_111 | Not started | Not started |
| [HIU_FLOW_112](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_112) | Mandatory for private | HIU_FLOW_112 | Not started | Not started |
| [HIU_FLOW_113](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_113) | Mandatory for private | HIU_FLOW_113 | Not started | Not started |
| [HIU_FLOW_114](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_114) | Mandatory for private | HIU_FLOW_114 | Not started | Not started |
| [HIU_FLOW_301](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_301) | Mandatory | Consent Request is expired | Not started | Not started |
| [HIU_FLOW_201](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_201) | Mandatory | Revoke Consent (Patient PHR App) | Not started | Not started |
| [HIU_FLOW_202](https://docs.abdm.gov.in/docs/hiecm/v3/resources/test-cases/m3#hiu_flow_202) | Mandatory | Revoke Consent | Not started | Not started |
