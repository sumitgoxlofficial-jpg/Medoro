# Sandbox M2 link-token callback

[Generation](https://docs.abdm.gov.in/docs/hiecm/v3/api/m2/endpoints/m2-abdm-link-token-hip/01-m2-post-v3-token-generate-token) · [HIP callback](https://docs.abdm.gov.in/docs/hiecm/v3/api/m2/endpoints/m2-callbacks/01-m2-post-v3-hip-token-on-generate-token)

Use only synthetic records on the isolated Render service. Keep ABDM disabled on the main app. This flow supports link-token issuance only. Care context linking, Scan and Share, consent and health data transfer callbacks are separate flows.

## Activation

1. Confirm the product has HIP scope and the assigned facility is eligible. Configure the sandbox credentials and facility list in PRODUCTION_ONBOARDING_GUIDE.md. Confirm HMS data flow approval before enabling HMS.
2. Configure ABDM_HIP_MAP as a JSON object mapping each exact product:tenantId:facilityId key from the allowlist to its issued X-HIP-ID. Use hospital or pharmacy as product.
3. Confirm the actual callback authentication profile with NHA. This implementation requires RS256 bearer JWTs with a trusted RSA public key (PEM, at least 2048 bits) in ABDM_CALLBACK_PUBLIC_KEY and exact ABDM_CALLBACK_ISSUER, ABDM_CALLBACK_AUDIENCE and ABDM_CALLBACK_SUBJECT for the gateway. This is a local security policy awaiting NHA interoperability testing. Never use an ABHA encryption certificate or a patient token as the signing trust anchor. If NHA uses a different profile, keep disabled pending adaptation.
4. Enable ABDM_ENABLED and ABDM_LINK_CALLBACK_ENABLED only after setup. Verify the public route rejects unsigned POSTs with 401. A 503 indicates disabled, missing configuration or service error. Register only the sandbox bridge base https://medoro-abdm-sandbox-7z2v.onrender.com in a base URL field. Confirm with NHA before replacing any existing bridge. The complete POST URL is https://medoro-abdm-sandbox-7z2v.onrender.com/api/v3/hip/token/on-generate-token. Verify cold starts do not exceed NHA timeouts.

## Test workflow

Use the existing ABHA address OTP flow to verify an @sbx address. After separate consent, an authorized same-origin session can POST JSON to /api/abdm/identity with action generate-link, product hospital or pharmacy, local record id in id, consent true, gender M/F/O/D/T/U and numeric yearOfBirth. Use test demographics matching the sandbox identity. No public outbound trigger or automatic requests on OTP verification.

A requested response indicates acceptance only. Query the existing status action for linkStatus. The receiver validates REQUEST-ID, TIMESTAMP (within five minutes), X-HIP-ID, bearer identity, address and response.requestId. A matching success or error returns 200 after storage. Matching retries get 200. Conflicts or unknown requests return 400. After an uncertain submission check status before retrying. Pending requests expire after five minutes. Success stores an encrypted token with a six-month validity marker. Unlink clears it. No token is returned to the browser. The scheduled cleanup clears expired link-token ciphertext, correlation IDs and receipt digests while preserving the verified identity. Verify the scheduler runs on the target service. Apply approved retention controls before broader use.

## Register through MEDORO

After the above prerequisites are configured, open the ABDM section in Pharmacy Privacy or Hospital Admin. Use **Test sandbox connection**, then **Check bridge**. The server opens a sandbox gateway session and calls [bridge-services](https://docs.abdm.gov.in/docs/hiecm/v3/api/gateway/endpoints/gateway-abdm-gateway/01-gateway-get-gateway-v3-bridge-services).

For an empty dedicated HIP bridge, choose **Register callback** and confirm. The server checks the anonymous receiver response, checks the bridge again, [sets its URL](https://docs.abdm.gov.in/docs/hiecm/v3/api/gateway/endpoints/gateway-abdm-gateway/03-gateway-patch-gateway-v3-bridge-url) to its own Render sandbox origin and reads it back. Registration affects the entire bridge. Do not change it concurrently in another tool. A shared bridge or conflicting destination needs manual review. If the response is uncertain, use **Check bridge** before retrying. Registration alone does not confirm signed callback delivery or NHA milestone approval.
