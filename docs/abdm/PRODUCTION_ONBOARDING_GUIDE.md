# Render deployment and production gates

Production exchange is unavailable in this revision. Even setting ABDM_ENVIRONMENT to production disables the client. Keep the production Render Blueprint at ABDM_ENABLED=false. Do not register the public Medoro service as a callback target.

## Isolated sandbox

**Check the host's network before anything else.** ABDM's sandbox firewall refuses some networks with an HTML 403, before it reads any credential. On 2026-12-24 a direct request from a US address was refused, and the same request sent through a proxy set to India reached the API. The Render Singapore sandbox also received a 403 at login on 2026-12-22. Render has no India region, so plan on a host in India. NHA has not confirmed the rule to us. From the candidate host run:

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://dev.abdm.gov.in/gateway/.well-known/openid-configuration
```

404 means the request reached ABDM. 403 means the firewall refused the host. The steps below describe the Render setup. The facility check, callback registration and boot-time check are limited to that host in `bridge.ts` and `setup-check.ts`, so moving the sandbox needs a code change there.

1. In a separate Render Blueprint select the abdm-render-sandbox branch and `render.abdm.yaml` at the repository root. Review plan availability and costs before applying. The file provisions medoro-abdm-sandbox and an isolated PostgreSQL 16 database with public database access disabled. Automatic deployment is off. The service derives APP_URL from its Render HTTPS address. On Render, sandbox calls require ABDM_SANDBOX_SERVICE=true, a matching APP_URL and RENDER_EXTERNAL_URL and the medoro-abdm-sandbox service hostname. Use a separate PostgreSQL database, storage, application URL, allowed origin, session secret, host key and cron secret. Disable public demo access. For first setup use a private SETUP_TOKEN and leave SETUP_OPEN unset. No production clone or real patient records. Check hosting region and subprocessors with the privacy lead before any external test.
2. Review the migrations and take a backup. At startup the Render entrypoint runs Prisma migrate deploy. Use a direct connection for migrations. Verify /api/health and /api/ready and check the database role can access AbdmSession. Its RLS denies ordinary non-owner roles by default. Never grant browser roles access or grant BYPASSRLS as a workaround.
3. In Render Environment, configure the relevant ABDM_HMS_CLIENT_ID and ABDM_HMS_CLIENT_SECRET or ABDM_PHARMACY_CLIENT_ID and ABDM_PHARMACY_CLIENT_SECRET. Verify credential scope for each application in the portal. Keep the values out of source control and support tickets. Treat application IDs as labels only.
4. Set ABDM_ENVIRONMENT=sandbox. Use the exact origins ABDM_GATEWAY_BASE_URL=https://dev.abdm.gov.in and ABDM_ABHA_BASE_URL=https://abhasbx.abdm.gov.in. The client pins both. ABDM_HIECM_BASE_URL and ABDM_CALLBACK_BASE_URL are reserved and have no effect.
5. The isolated Blueprint generates ABDM_SANDBOX_SEED. HKDF derives the test encryption key from that seed. For local development, an alternative is a dedicated random 32-byte ABDM_SANDBOX_KEY encoded as 64 hex characters. Use exactly one source. Retain it securely for the lifetime of the test data. Key rotation needs a controlled migration or withdrawal of all links first.
6. Set ABDM_SANDBOX_FACILITIES to comma-separated entries of the form `hospital:<tenant UUID>:<hospital UUID>` or `pharmacy:<tenant UUID>:<branch UUID>`. The sandbox administration panel shows the exact local entry for each authorized facility. Use Medoro IDs. This controls local routing only. Obtain registry identifiers separately.
7. HMS also requires administrator approval in HMIS_DATA_FLOWS. Merge an abdm.exchange entry with destination https://abhasbx.abdm.gov.in and real purpose, approvedAt and approvedBy fields. Preserve other approved flows.
8. After confirming isolation, enable ABDM_ENABLED=true on that sandbox service only. Redeploy, check status in the matching administration screen and follow the [test script](SANDBOX_TEST_REPORT.md). Select Test sandbox connection to verify the gateway session and encryption certificate. No patient or OTP data is sent during the check. A successful connection does not establish certification.
9. Keep the existing authenticated scheduler running. Expiry checks happen at verification time even if a free instance sleeps. Monitor the cron heartbeat for delayed cleanup. No new worker or paid Render resource was provisioned.

## Stop and recover

Disable ABDM_ENABLED, restart and verify the controls disappear and API access fails closed. Preserve incident evidence without identifiers. Revoke exposed credentials. Roll back to a compatible application image while preserving the additive schema. Never reset the production database.

## Before production

Finish applicable flows and validate the official [NHA checklist](NHA_SUBMISSION_CHECKLIST.md). Obtain written authorization for each product. Confirm India data residency, retention, auditing, callback availability and capacity requirements. The existing Render region in render.yaml is Singapore. Assess that explicitly before processing regulated data. Provision separate approved production secrets and endpoints only after a reviewed implementation adds production support, isolated keys, signed callbacks, runbooks and a tested rollback.

## Optional synthetic enrollment rehearsal

Use only an isolated sandbox, with NHA authorization and assigned synthetic identities. Leave ABDM_TEST_ENROLMENTS unset otherwise. Never use live patient, Aadhaar or staff data. Ask the designated manager to verify the records and approve the sandbox location and consent wording before any external test.

In the isolated service's private environment settings, ABDM_TEST_ENROLMENTS is a JSON object keyed by product:tenantId:facilityId:recordId. Use hospital and the test patient ID or pharmacy and the test customer ID. Each value has name (exact saved synthetic name), mobile (ten-digit test string), aadhaar (twelve-digit synthetic test string) and verifyMobile (boolean, true if a different communication mobile must be verified). Keep these values out of source control, screenshots and chat. Remove the test configuration after the exercise.

Open the saved test record without an existing ABHA and check its ABHA link. Select Create or recover a test ABHA. Review test authorization and request the code. Confirm with the assigned test OTP. If requested, verify the communication mobile in the second step. A cancellation after creation cannot undo the remote account. After any ambiguous response check for an existing account before trying again. The returned test number is shown to the operator for separate voluntary verification. No automatic record link is made.
