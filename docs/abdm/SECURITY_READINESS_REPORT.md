# ABDM security review

**Disposition — internal sandbox development only.** No VAPT, independent compliance opinion or production authorization.

| Actor | Allowed operation |
| --- | --- |
| HMS organization manager | See tenant identity attempt counts on Hospital Admin |
| HMS patient editor | Use the registered hospital in scope after deployment and flow approval |
| Pharmacy users administrator | See current branch counts in Privacy & data |
| Pharmacy operator with payments and sale | Manage a saved customer link in an approved branch |
| Support, impersonation, read-only and inactive business contexts | No identity changes |
| HIP, HIU, patient portal and external callback senders | No new clinical exchange access |

The server re-derives scope from the session, product and local record. Hospital authorization omits break-glass access. PostgreSQL enforces ownership on active writes, one current link per subject and one scoped digest per number. Browser database roles are revoked. Row security is enabled. Database owners bypass RLS, so application checks remain essential. Existing global RLS readiness code does not establish per-request isolation by itself.

## Data lifecycle

- An affirmative consent field is required for a new attempt. Its actor and creation time are retained. This is a local attestation only. The identity link confers no permission to release clinical data.
- OTP and gateway, temporary and profile tokens stay transient. The client uses RSA OAEP from the sandbox certificate and refuses unknown padding. It pins origins, rejects redirects and times out individual requests after ten seconds.
- A challenge holds an AES-256-GCM envelope for five minutes. Additional authenticated data binds session, actor, subject, facility, tenant, product and challenge. A conditional update consumes the challenge once before checking the OTP. Failures require a new attempt. No automatic OTP resends.
- Linked values are sealed separately. HMAC lookup is facility-scoped. Edits to local details trigger a changed status. Unlink clears encrypted identifiers and lookup values, preserving a withdrawal event. Customer erasure deletes corresponding attempts. Manual HMS demographics remain independent.
- The new route uses CSRF checks, no-store responses and fixed error messages. Rate limits cover the actor and keyed identifier. Monitor failed and expired counts. Treat repeated mismatches as a reason to investigate.

## Release blockers

Establish retention for historical metadata and backups, immutable consent proof, key rotation, authorized unlinking, monitoring and breach response. Review support access, existing plaintext ABHA fields, search query logs, legacy FHIR exports and erasure across backups. Existing general FHIR consent or emergency access must never authorize ABDM transfer. Confirm administrative scope for each facility and test with the real Render database role. Validate callbacks, current consent, revocation races, transfer encryption and provenance before enabling any exchange. The local envelope is solely for at-rest protection.
