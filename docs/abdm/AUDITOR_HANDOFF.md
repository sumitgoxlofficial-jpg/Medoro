# MEDORO | ABDM assessment preparation

**Internal preparation only. No NHA acceptance or independent audit is recorded.** This packet is for scoping and evidence collection. It does not authorize testing against a live system.

| Product | Sandbox application | Case register |
|---|---|---|
| Medoro HMS | APP-2026-17569 | HMS.csv |
| Medoro Pharmacy | APP-2026-17570 | Pharmacy.csv |

Each register has 100 M1, 13 M2 and 16 M3 public cases. The repository baseline is historical. Use RELEASE_AUDIT.md for newer engineering work. Confirm applicability in the signed-in portal before assigning pass or fail. Preserve the original registers. Work in separate copies per product and release.

## Entry conditions for independent review

1. The authorized representative confirms the product, portal checklist, operator permissions, assigned sandbox facility and approved HIP and HIU roles. Verify applicable data location requirements before testing. Use only approved synthetic records.
2. The release owner records the staging commit, service, migrations, role matrix and configuration differences from production. The separate Render sandbox has its own branch. Do not presume production equivalence. Verify the time-limited test database and cleanup scheduler before a demonstration.
3. The organization verifies the functional testing agency and the security auditor's current empanelment, obtains scope and price in writing, and approves dates, systems, emergency contacts and stop conditions. Agree on certificate coverage for each platform. No engagement has been booked.
4. Provide temporary least-privilege accounts via a secure channel. Never include credentials in the registers. Agree on handling and deletion of evidence, retests and certificate validity.

## Evidence to request

| Control | Expected evidence |
|---|---|
| Voluntary identity | Synthetic enrollment and authentication, refusal, failed OTP, retry, local unlink and separate facility records |
| Scan and Share | Correct token on the test PHR, counter-specific reuse, conflicting identity routed for review and verified expiry |
| Provider exchange | Confirmed link, validated signed FHIR document, scope-limited encrypted delivery and reconciled acknowledgement |
| Consent | PHR decision, matched request, verified signed artefact, authorized display with provenance, revocation and expiry denial |
| Operations | Redacted access history, scheduled erasure evidence, key rotation, incident response and recovery rehearsal |
| Exit | Agency report and functional certificate, security report, applicable Safe to Host coverage, signed undertaking, demonstration decisions and NHA receipt |

For each item record product, official case ID, build, UTC time, roles, expected outcome, actual result, reviewer and restricted evidence reference. Redact all identifiers, credentials, health information and OTPs. Track exceptions through retest. Do not mark a case accepted without the corresponding agency decision.

## Decisions still needed

- Confirm NHA access, eligible facilities, supported flows and callbacks. See NHA_SUBMISSION_CHECKLIST.md.
- Complete missing product workflows before formal evaluation. See RELEASE_AUDIT.md and SECURITY_READINESS_REPORT.md.
- Confirm independent testing and signatory arrangements. The signed undertaking and submission must reflect the actual evidence.

[Official exit guidance](https://docs.abdm.gov.in/docs/hiecm/v3/getting-started/going-live) · [Sandbox portal](https://sbxai.abdm.gov.in/portal/)
