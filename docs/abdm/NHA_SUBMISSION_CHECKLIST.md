# Product submission checklist

Run this process separately for [Medoro Pharmacy](https://sbxai.abdm.gov.in/portal/) APP-2026-17570 and [Medoro HMS](https://sbxai.abdm.gov.in/portal/) APP-2026-17569. Portal-specific forms, actions, auditor eligibility and evidence requirements still require authenticated confirmation.

1. Sign in as the authorized organization representative. Select the exact product and verify its category, current milestone, issued clients, bridge and facility registrations.
2. Export the current product checklist and compare each applicable case with the [public case matrix](MILESTONE_REQUIREMENTS_MATRIX.md). Record the authority for exclusions, including Pharmacy HIP and HIU scope. Confirm applicable HFR, HPR and security assessment requirements.
3. Configure the isolated [Render sandbox](PRODUCTION_ONBOARDING_GUIDE.md). Use only assigned test identities. Complete missing M1 workflows before scheduling evaluation.
4. Execute every applicable positive and negative case against NHA. Record the build, facility, timestamps, redacted request identifiers, expected and observed results, and a sanitized screenshot or recording. Store evidence in access-controlled storage. Exclude OTPs, tokens, identifiers and credentials.
5. Reconcile failures. Attach the required evidence in the selected product's authenticated evaluation workflow, arrange the demonstration and retain the submission receipt. Update milestone status only from the portal decision.
6. After prerequisites unlock, demonstrate HIP discovery, linking and encrypted transfer of an authorized clinical record. Supply the requested FHIR validator output. Demonstrate HIU consent request, patient approval, retrieval, authorized display and denial after revocation. Reconcile every callback.
7. Obtain the current exit checklist, required security reports, remediation verification, legal acceptance and production permission for each product. Archive approval and issued production scopes independently. Keep exchange disabled until the engineering release gates also pass.

No submission was made. No product approval, official screenshot, audit certificate or live transaction evidence is included.

The [public sandbox lifecycle](https://sbxai.abdm.gov.in/) describes functional and error-path tests, FHIR R4 checks and submission of gateway evidence before production access. It lists native facility and professional registration under [M4](https://docs.abdm.gov.in/docs/hiecm/v3/milestones/m4). Confirm M4 applicability independently for each application. The public lifecycle does not settle whether a particular external auditor, VAPT report or validity period applies to these two submissions.
