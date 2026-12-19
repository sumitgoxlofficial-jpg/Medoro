# Product submission checklist

Run this process separately for [Medoro Pharmacy](https://sbxai.abdm.gov.in/portal/) APP-2026-17570 and [Medoro HMS](https://sbxai.abdm.gov.in/portal/) APP-2026-17569. Portal-specific forms, actions, auditor eligibility and evidence requirements still require authenticated confirmation.

1. Sign in as the authorized organization representative. Select the exact product and verify its category, current milestone, issued clients, bridge and facility registrations.
2. Export the current product checklist and compare each applicable case with the [public case matrix](MILESTONE_REQUIREMENTS_MATRIX.md). Record the authority for exclusions, including Pharmacy HIP and HIU scope. Confirm applicable HFR, HPR and security assessment requirements.
3. Configure the isolated [Render sandbox](PRODUCTION_ONBOARDING_GUIDE.md). Use only assigned test identities. Complete missing M1 workflows before scheduling evaluation.
4. Execute every applicable positive and negative case against NHA. Record the build, facility, timestamps, redacted request identifiers, expected and observed results, and a sanitized screenshot or recording. Store evidence in access-controlled storage. Exclude OTPs, tokens, identifiers and credentials.
5. Verify every applicable milestone end to end. Track each portal prerequisite separately. The [NHA exit process](https://docs.abdm.gov.in/docs/hiecm/v3/getting-started/going-live) covers the whole integration once. Confirm the product grouping and required forms with NHA before filing.
6. Obtain an eligible HFR facility identifier through the NHPR portal or authorized registry workflow. Link that facility to the correct bridge and roles. For API-based registration the facility manager supplies authorization through their HPID. Confirm that each test facility has the correct HIP or HIU role before exchanging anything. M4 applies when offering native registry enrollment. See [milestones](https://docs.abdm.gov.in/docs/hiecm/v3/milestones).
7. Rehearse the scenarios below, then demonstrate the working integration to the NHA integration team. Confirm the accepted testing agencies and document formats. Obtain an empanelled functional test report and certificate. For security testing use a CERT-In empanelled auditor on the staging URL, with equivalent production scope. Verify any existing Safe to Host certificate covers the exact application and remains valid. Assess web, Android and iOS separately. Confirm re-audit scope after backend or major changes. Never present local checks as independent certification.
8. Attach the functional testing report and certificate, security report, signed undertaking in the confirmed format and other requested documents to the exit form. Retain the Safe to Host certificate. The authorized representative signs the undertaking. Archive the submission receipt and reviewer decisions privately.
9. Present the integrated solution to the Health Tech Committee. Record all four review decisions and dates. Only after approval provision separate production credentials and approved hosts. The current MEDORO client permits sandbox use only. Production requires a separate engineering release.

## Demonstration rehearsal

Use an assigned synthetic profile. Record the application, exact build and facility before starting. Stop at the first failed precondition. Use the HMS and Pharmacy CSV sheets for redacted evidence references.

| Scenario | Operator action | Evidence required before claiming success |
|---|---|---|
| Identity | Demonstrate voluntary registration without ABHA, test enrollment, returning profile, failure, retry and local withdrawal | No duplicate beneficiary or involuntary link. Match confirmed by test profile |
| Scan and Share | Scan at two counters, repeat the first scan, try a conflicting profile | Signed inbound profile, correct queue reuse, returned token, no disclosure across facilities |
| HIP | With consent, link a signed test prescription to its care context, then test authorized transfer and rejection | Correct facility and patient, FHIR validation, encrypted exchange and reconciled acknowledgements |
| HIU | Request a narrow date range and record type, approve in the PHR, display with provenance, revoke and retry | Only authorized records visible and access denied after revocation or expiry |
| Privacy and resilience | Withdraw consent, replay a callback and inspect a redacted audit trail | No duplicate writes, stored tokens removed on withdrawal and no secrets in evidence |

The registration and matching decisions in scan.ts are local tests only. The live inbound share endpoint, queue transactions and on-share acknowledgement remain outstanding. Confirm expiry units with NHA before using the 60-minute token case. Do not claim clinical exchange or production authorization from this rehearsal.
