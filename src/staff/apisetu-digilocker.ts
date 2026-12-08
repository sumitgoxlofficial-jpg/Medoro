import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { db } from "@/server/db";
import { UserError } from "@/server/action";
import { log } from "@/server/log";
import { seal, unseal, unsealClient } from "@/server/vault";
import {
  compareDeclaredAddress,
  hashIdentifier,
  isoDob,
  matchAadhaarIdentity,
  namesMatch,
  normalizeGrantedScopes,
  parseEAadhaar,
  parseIssuedPanXml,
  parseUserDetails,
  resolveApprovedScopes,
  verifyXmlDocument,
  type AddressComparisonStatus,
  type ParsedAddress,
} from "./apisetu-crypto";

// Primary consent-based identity and document verification through MEDORO's registered API Setu DigiLocker AuthPartner app.
// Strictly scoped to MEDORO employees (kind = "team") and reference partners (role = "partner").
// Pharmacy, distributor, and customer registration remain untouched.

export type ActorKind = "team" | "partner";

type Env = Record<string, string | undefined>;
const FLOW_COOKIE = "medoro_apisetu_dl";
const FLOW_COOKIE_PATH = "/staff";

const b64u = (b: Buffer) => b.toString("base64url");
const timingEqual = (a: string, b: string) =>
  a.length > 0 && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const flowCookieOpts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: FLOW_COOKIE_PATH,
  maxAge,
});

/** End-user DigiLocker OAuth 2.0 + PKCE configuration. Separate from API Setu app-level client_credentials. */
export function digilockerAuthConfig(env: Env = process.env) {
  const id = (env.DIGILOCKER_CLIENT_ID || env.APISETU_DIGILOCKER_CLIENT_ID || "").trim();
  const secret = (env.DIGILOCKER_CLIENT_SECRET || env.APISETU_DIGILOCKER_CLIENT_SECRET || "").trim();
  const base = (env.DIGILOCKER_BASE || env.APISETU_DIGILOCKER_BASE || "").trim().replace(/\/+$/, "");
  const redirect = (
    env.DIGILOCKER_REDIRECT_URI ||
    env.APISETU_DIGILOCKER_REDIRECT_URI ||
    (env.APP_URL ? env.APP_URL.replace(/\/+$/, "") + "/staff/hrms/digilocker/callback" : "")
  ).trim();
  if (!id || !secret || !base || !redirect) return null;

  const scopes = resolveApprovedScopes(env.DIGILOCKER_SCOPES || env.APISETU_DIGILOCKER_SCOPES);
  return {
    id,
    secret,
    base,
    redirect,
    scopes,
    authorize: (env.DIGILOCKER_AUTHORIZE_URL || `${base}/public/oauth2/1/authorize`).trim(),
    token: (env.DIGILOCKER_TOKEN_URL || `${base}/public/oauth2/1/token`).trim(),
    revoke: (env.DIGILOCKER_REVOKE_URL || `${base}/public/oauth2/1/revoke`).trim(),
    user: (env.DIGILOCKER_USER_URL || `${base}/public/oauth2/1/user`).trim(),
    issued: (env.DIGILOCKER_ISSUED_URL || `${base}/public/oauth2/2/files/issued`).trim(),
    eaadhaar: (env.DIGILOCKER_EAADHAAR_URL || `${base}/public/oauth2/3/xml/eaadhaar`).trim(),
    xmlByUri: `${base}/public/oauth2/1/xml`,
    partnerApproved: env.APISETU_PARTNER_APPROVED === "true",
    complianceConfirmed: env.APISETU_COMPLIANCE_CONFIRMED === "true",
  };
}

/** Separate application-level API Setu / backend authentication (never substitutes for user DigiLocker consent). */
export function apiSetuAppAuthConfig(env: Env = process.env) {
  const tokenUrl = (env.APISETU_APP_TOKEN_URL || "").trim();
  const clientId = (env.APISETU_APP_CLIENT_ID || "").trim();
  const clientSecret = (env.APISETU_APP_CLIENT_SECRET || "").trim();
  const apiKey = (env.APISETU_API_KEY || "").trim();
  const panVerifyUrl = (env.PAN_VERIFY_URL || "").trim();
  return {
    appAuthConfigured: !!(clientId && (clientSecret || apiKey)),
    tokenUrl,
    clientId,
    clientSecret,
    apiKey,
    panVerifyUrl,
  };
}

export function digilockerReadiness(env: Env = process.env) {
  const cfg = digilockerAuthConfig(env);
  const app = apiSetuAppAuthConfig(env);
  return {
    configured: !!cfg,
    partnerApproved: cfg?.partnerApproved ?? false,
    complianceConfirmed: cfg?.complianceConfirmed ?? false,
    registeredCallback: cfg?.redirect ?? "",
    scopes: cfg?.scopes ?? resolveApprovedScopes(env.DIGILOCKER_SCOPES),
    appAuthConfigured: app.appAuthConfigured,
    panVerifyConfigured: !!app.panVerifyUrl,
    readyForLiveActivation:
      !!cfg && cfg.partnerApproved && cfg.complianceConfirmed,
  };
}

async function fetchAppClientCredentialsToken(appCfg: ReturnType<typeof apiSetuAppAuthConfig>): Promise<string | null> {
  if (!appCfg.tokenUrl || !appCfg.clientId || !appCfg.clientSecret) return null;
  const r = await fetch(appCfg.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: appCfg.clientId,
      client_secret: appCfg.clientSecret,
    }),
  });
  if (!r.ok) return null;
  const j = (await r.json().catch(() => ({}))) as { access_token?: string };
  return j.access_token ?? null;
}

/**
 * Separate authorised PAN verification service used only when active PAN status must be established.
 * Uses application-level authentication (client_credentials / API key), never end-user DigiLocker tokens.
 */
async function checkActivePanService(
  pan: string,
  applicantName: string,
  env: Env = process.env,
): Promise<"active_verified" | "active_failed" | "unavailable"> {
  const appCfg = apiSetuAppAuthConfig(env);
  if (!appCfg.panVerifyUrl) return "unavailable";
  try {
    const appToken = await fetchAppClientCredentialsToken(appCfg);
    const reqHeaders: Record<string, string> = { "content-type": "application/json" };
    if (appCfg.clientId) reqHeaders["X-APISETU-CLIENTID"] = appCfg.clientId;
    if (appCfg.apiKey) reqHeaders["X-APISETU-APIKEY"] = appCfg.apiKey;
    if (appToken) reqHeaders["authorization"] = `Bearer ${appToken}`;

    const r = await fetch(appCfg.panVerifyUrl, {
      method: "POST",
      headers: reqHeaders,
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({ pan, name: applicantName }),
    });
    if (!r.ok) return "unavailable";
    const j = (await r.json().catch(() => ({}))) as { valid?: boolean; status?: string; active?: boolean };
    const isActive = j.active === true || j.valid === true || String(j.status ?? "").toUpperCase() === "VALID";
    return isActive ? "active_verified" : "active_failed";
  } catch {
    return "unavailable";
  }
}

async function writeIdentityAudit(params: {
  staffId: string;
  actorKind: ActorKind;
  event: string;
  outcome: "ok" | "mismatch" | "denied" | "error";
  consentedScopes?: string;
  detailSafe?: string;
}) {
  let ip: string | null = null;
  try {
    const h = await headers();
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  } catch {
    ip = null;
  }
  await db.staffIdentityAudit.create({
    data: {
      staffId: params.staffId,
      actorKind: params.actorKind,
      event: params.event,
      outcome: params.outcome,
      consentedScopes: params.consentedScopes ?? "",
      // Enforce zero PII in audit detail
      detailSafe: (params.detailSafe ?? "").slice(0, 300),
      ip,
    },
  });
}

type FlowPayload = {
  state: string;
  verifier: string;
  nonce: string;
  staffId: string;
  actorKind: ActorKind;
  declaredAddress: string;
  scopes: string[];
  exp: number;
};

/**
 * Initiates consented API Setu / DigiLocker OAuth 2.0 + PKCE verification for an employee or reference partner.
 * Pharmacy, distributor, and customer accounts are rejected.
 */
export async function beginConsentFlow(
  staffId: string,
  opts: { consentGiven?: boolean; declaredAddress?: string } = {},
): Promise<string> {
  const cfg = digilockerAuthConfig();
  if (!cfg) {
    throw new UserError("API Setu DigiLocker isn’t set up on this server yet. Upload your proof documents instead.");
  }
  if (process.env.NODE_ENV === "production" && (!cfg.partnerApproved || !cfg.complianceConfirmed)) {
    throw new UserError(
      "API Setu partner approval and compliance sign-off (APISETU_PARTNER_APPROVED=true & APISETU_COMPLIANCE_CONFIRMED=true) must be confirmed before live activation.",
    );
  }
  if (opts.consentGiven === false) {
    throw new UserError("Explicit consent is required before connecting to DigiLocker.");
  }

  const user = await db.staffUser.findFirst({
    where: { id: staffId, status: "active" },
    select: { id: true, kind: true, role: true, hr: { select: { aadhaarLast4: true, address: true } } },
  });
  if (!user || (user.kind !== "team" && user.role !== "partner")) {
    throw new UserError("DigiLocker verification applies exclusively to Medoro employees and reference partners.");
  }
  const actorKind: ActorKind = user.role === "partner" ? "partner" : "team";

  if (actorKind === "team" && !user.hr?.aadhaarLast4) {
    throw new UserError("Enter and save your Aadhaar number first.");
  }

  const declaredAddress = (opts.declaredAddress ?? user.hr?.address ?? "").trim().slice(0, 500);
  const existing = await db.staffIdentityVerification.findUnique({
    where: { staffId: user.id },
    select: { declaredCurrentAddress: true },
  });
  const effectiveDeclared = declaredAddress || existing?.declaredCurrentAddress || "";

  await db.staffIdentityVerification.upsert({
    where: { staffId: user.id },
    create: {
      staffId: user.id,
      actorKind,
      consentGivenAt: new Date(),
      consentedScopes: cfg.scopes.join(" "),
      declaredCurrentAddress: effectiveDeclared,
    },
    update: {
      actorKind,
      consentGivenAt: new Date(),
      consentedScopes: cfg.scopes.join(" "),
      ...(effectiveDeclared ? { declaredCurrentAddress: effectiveDeclared } : {}),
    },
  });

  const state = b64u(randomBytes(32));
  const verifier = b64u(randomBytes(48));
  const nonce = b64u(randomBytes(24));

  const payload: FlowPayload = {
    state,
    verifier,
    nonce,
    staffId: user.id,
    actorKind,
    declaredAddress: effectiveDeclared,
    scopes: cfg.scopes,
    exp: Date.now() + 600_000,
  };
  (await cookies()).set(FLOW_COOKIE, b64u(seal(JSON.stringify(payload))), flowCookieOpts(600));

  await writeIdentityAudit({
    staffId: user.id,
    actorKind,
    event: "oauth_started",
    outcome: "ok",
    consentedScopes: cfg.scopes.join(" "),
    detailSafe: "PKCE S256 consent redirect issued",
  });

  const q = new URLSearchParams({
    response_type: "code",
    client_id: cfg.id,
    redirect_uri: cfg.redirect,
    scope: cfg.scopes.join(" "),
    state,
    nonce,
    code_challenge: b64u(createHash("sha256").update(verifier).digest()),
    code_challenge_method: "S256",
  });
  return `${cfg.authorize}?${q.toString()}`;
}

async function consumeFlow(): Promise<FlowPayload | null> {
  const jar = await cookies();
  const raw = jar.get(FLOW_COOKIE)?.value;
  jar.set(FLOW_COOKIE, "", flowCookieOpts(0));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(unsealClient(Buffer.from(raw, "base64url")).toString()) as FlowPayload;
    return parsed.exp > Date.now() ? parsed : null;
  } catch {
    return null;
  }
}

function decodeJwtClaims(idToken: string): Record<string, unknown> | null {
  try {
    const parts = idToken.split(".");
    if (parts.length !== 3) return null;
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function revokeDigiLockerTokens(
  cfg: NonNullable<ReturnType<typeof digilockerAuthConfig>>,
  accessToken: string,
  refreshToken?: string,
): Promise<boolean> {
  let allOk = true;
  for (const [hint, tok] of [["access_token", accessToken], ["refresh_token", refreshToken]] as const) {
    if (!tok) continue;
    try {
      const r = await fetch(cfg.revoke, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        signal: AbortSignal.timeout(8_000),
        body: new URLSearchParams({
          token: tok,
          token_type_hint: hint,
          client_id: cfg.id,
          client_secret: cfg.secret,
        }),
      });
      if (!r.ok && r.status !== 404) allOk = false;
    } catch {
      allOk = false;
    }
  }
  return allOk;
}

export type DigiLockerFinishResult = {
  staffId: string;
  actorKind: ActorKind;
  result: "verified" | "needs_address_proof" | "review";
  why: string[];
  addressStatus: AddressComparisonStatus | "pending";
  panStatus: "absent" | "matched" | "mismatch" | "active_verified" | "active_failed" | "manual_review";
  aadhaarSignatureValid: boolean;
  tokenRevoked: boolean;
};

type IssuedDocItem = { uri?: string; doctype?: string; issuerid?: string; issuer?: string; mime?: string };

/**
 * Completes the API Setu / DigiLocker OAuth 2.0 + PKCE callback:
 * validates state, exchanges code for token, reads ONLY user-authorised data,
 * verifies issuer & XML signatures, checks identity + optional PAN + declared current address,
 * revokes OAuth tokens immediately, and stores only sanitized verification outcomes.
 */
export async function finishConsentFlow(params: {
  code: string;
  state: string;
  error?: string;
  errorDescription?: string;
}): Promise<DigiLockerFinishResult> {
  const cfg = digilockerAuthConfig();
  const flow = await consumeFlow();
  if (!cfg || !flow || !timingEqual(flow.state, params.state)) {
    throw new UserError("That DigiLocker sign-in expired or had an invalid state. Try again.");
  }

  if (params.error) {
    await writeIdentityAudit({
      staffId: flow.staffId,
      actorKind: flow.actorKind,
      event: "oauth_callback_rejected",
      outcome: "denied",
      consentedScopes: flow.scopes.join(" "),
      detailSafe: `OAuth error returned: ${params.error}`.slice(0, 120),
    });
    throw new UserError("You didn’t allow DigiLocker access. You can try again, or upload your proof documents.");
  }
  if (!params.code) {
    throw new UserError("DigiLocker didn’t send a sign-in code. Try again, or upload your proof documents.");
  }

  const user = await db.staffUser.findFirst({
    where: { id: flow.staffId, status: "active" },
    select: {
      id: true,
      name: true,
      kind: true,
      role: true,
      bank: { select: { panSealed: true, panMasked: true } },
      hr: { select: { aadhaarLast4: true, dob: true, gender: true, address: true, panSealed: true, panMasked: true } },
    },
  });
  if (!user || (user.kind !== "team" && user.role !== "partner")) {
    throw new UserError("Account is not eligible for employee/partner DigiLocker verification.");
  }

  // Exchange authorization code for access token (confidential client + PKCE code_verifier)
  const tokRes = await fetch(cfg.token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: params.code,
      client_id: cfg.id,
      client_secret: cfg.secret,
      redirect_uri: cfg.redirect,
      code_verifier: flow.verifier,
    }),
  });
  const tokJson = (await tokRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    id_token?: string;
    scope?: string;
    error?: string;
  };
  if (!tokRes.ok || !tokJson.access_token) {
    log.error("apisetu digilocker token exchange failed", { status: tokRes.status, error: tokJson.error });
    await writeIdentityAudit({
      staffId: user.id,
      actorKind: flow.actorKind,
      event: "token_exchanged",
      outcome: "error",
      detailSafe: `Token exchange rejected (${tokRes.status})`,
    });
    throw new UserError("DigiLocker didn’t accept the sign-in. Try again.");
  }

  const accessToken = tokJson.access_token;
  const refreshToken = tokJson.refresh_token;
  const grantedScopes = normalizeGrantedScopes(tokJson.scope, flow.scopes);

  if (tokJson.id_token) {
    const claims = decodeJwtClaims(tokJson.id_token);
    if (claims?.nonce && !timingEqual(String(claims.nonce), flow.nonce)) {
      await revokeDigiLockerTokens(cfg, accessToken, refreshToken);
      throw new UserError("DigiLocker OIDC nonce mismatch. Please sign in again.");
    }
  }

  await writeIdentityAudit({
    staffId: user.id,
    actorKind: flow.actorKind,
    event: "token_exchanged",
    outcome: "ok",
    consentedScopes: [...grantedScopes].join(" "),
    detailSafe: "Authorization code exchanged with PKCE",
  });

  let tokenRevoked = false;
  try {
    const authHeaders = { authorization: `Bearer ${accessToken}` };

    // 1. Optional OIDC / User Details endpoint (only when profile/openid/address granted)
    let userDetails: ReturnType<typeof parseUserDetails> | null = null;
    if (grantedScopes.has("openid") || grantedScopes.has("profile") || grantedScopes.has("address")) {
      const uRes = await fetch(cfg.user, { headers: authHeaders, signal: AbortSignal.timeout(12_000) }).catch(() => null);
      if (uRes && uRes.ok) {
        const uj = (await uRes.json().catch(() => null)) as Record<string, unknown> | null;
        if (uj) userDetails = parseUserDetails(uj);
      }
    }

    // 2. Issued Documents catalog (only when files.issueddocs / issued_docs granted)
    let issuedItems: IssuedDocItem[] = [];
    if (grantedScopes.has("files.issueddocs") || grantedScopes.has("issued_docs")) {
      const issRes = await fetch(cfg.issued, { headers: authHeaders, signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (issRes && issRes.ok) {
        const ij = (await issRes.json().catch(() => ({}))) as { items?: IssuedDocItem[] };
        if (Array.isArray(ij.items)) issuedItems = ij.items;
      }
    }

    // 3. Read consented e-Aadhaar XML
    const aadhaarItem = issuedItems.find((i) => String(i.doctype ?? "").toUpperCase() === "ADHAR");
    const eaadhaarRes = await fetch(cfg.eaadhaar, { headers: authHeaders, signal: AbortSignal.timeout(20_000) });
    if (!eaadhaarRes.ok) {
      log.error("digilocker e-aadhaar read failed", { status: eaadhaarRes.status });
      throw new UserError("Couldn’t read your Aadhaar from DigiLocker. Make sure it is linked in your DigiLocker, or upload your card instead.");
    }
    const eaadhaarXml = await eaadhaarRes.text();
    const xmlCheck = verifyXmlDocument(eaadhaarXml, aadhaarItem?.issuerid || "in.gov.uidai");
    if (xmlCheck.signaturePresent && !xmlCheck.signatureValid) {
      await writeIdentityAudit({
        staffId: user.id,
        actorKind: flow.actorKind,
        event: "identity_checked",
        outcome: "error",
        detailSafe: `Aadhaar XML signature failed (${xmlCheck.reason ?? "invalid"})`,
      });
      throw new UserError("DigiLocker returned an Aadhaar XML whose digital signature could not be verified.");
    }

    const ea = parseEAadhaar(eaadhaarXml);
    if (!ea) {
      throw new UserError("DigiLocker didn’t return a readable Aadhaar record. Upload your Aadhaar card instead.");
    }

    // Deterministic identity comparison
    const profileDob = user.hr?.dob ? user.hr.dob.toISOString().slice(0, 10) : null;
    const identityWhy = matchAadhaarIdentity(ea, {
      last4: flow.actorKind === "team" ? user.hr?.aadhaarLast4 : null,
      name: user.name,
      dob: profileDob || userDetails?.dob || null,
      gender: user.hr?.gender || userDetails?.gender || null,
    });

    if (identityWhy.length > 0) {
      await writeIdentityAudit({
        staffId: user.id,
        actorKind: flow.actorKind,
        event: "identity_checked",
        outcome: "mismatch",
        detailSafe: `Identity fields mismatched (${identityWhy.length})`,
      });
      await db.staffIdentityVerification.update({
        where: { staffId: user.id },
        data: { overallStatus: "needs_review" },
      });
      return {
        staffId: user.id,
        actorKind: flow.actorKind,
        result: "review",
        why: identityWhy,
        addressStatus: "pending",
        panStatus: "absent",
        aadhaarSignatureValid: xmlCheck.signatureValid,
        tokenRevoked: false,
      };
    }

    // 4. Address Comparison Policy: compare consented DigiLocker address with declared current address.
    // Never mark current residence established solely from Aadhaar when declared address is missing or differs.
    const digiAddress: ParsedAddress | null = ea.address ?? userDetails?.address ?? null;
    const declaredCurrent = (flow.declaredAddress || user.hr?.address || "").trim();
    const addrComp = compareDeclaredAddress(digiAddress, declaredCurrent);
    const addrNeedsProof = addrComp.status === "mismatch" || (!!declaredCurrent && addrComp.status === "missing_document");
    const nextAddressStatus: AddressComparisonStatus | "pending" =
      addrComp.status === "missing_declared" ? "pending" : addrComp.status;

    await writeIdentityAudit({
      staffId: user.id,
      actorKind: flow.actorKind,
      event: "address_compared",
      outcome: addrComp.status === "matched" ? "ok" : "mismatch",
      detailSafe: `Address comparison status=${nextAddressStatus}`,
    });

    // 5. Optional PAN Policy
    let suppliedPanPlain = "";
    if (user.hr?.panSealed) {
      try { suppliedPanPlain = unseal(user.hr.panSealed).toString().trim().toUpperCase(); } catch { suppliedPanPlain = ""; }
    } else if (user.bank?.panSealed) {
      try { suppliedPanPlain = unseal(Buffer.from(user.bank.panSealed, "base64")).toString().trim().toUpperCase(); } catch { suppliedPanPlain = ""; }
    }
    const panMasked = user.hr?.panMasked || user.bank?.panMasked || "";
    const panSupplied = !!suppliedPanPlain || !!panMasked;

    let panStatus: DigiLockerFinishResult["panStatus"] = "absent";
    let panIssuerId = "";
    let panSignatureValid = false;
    let panVerifiedAt: Date | null = null;
    const panMismatchWhy: string[] = [];

    if (panSupplied) {
      const panItem = issuedItems.find((i) => String(i.doctype ?? "").toUpperCase() === "PANCR");
      if (panItem?.uri) {
        const panXmlRes = await fetch(`${cfg.xmlByUri}/${encodeURIComponent(panItem.uri)}`, {
          headers: authHeaders,
          signal: AbortSignal.timeout(15_000),
        }).catch(() => null);
        if (panXmlRes && panXmlRes.ok) {
          const panXml = await panXmlRes.text();
          const panSig = verifyXmlDocument(panXml, panItem.issuerid || "in.gov.incometax");
          panIssuerId = panSig.issuerId;
          panSignatureValid = panSig.signatureValid;
          const parsedPan = parseIssuedPanXml(panXml);
          if (parsedPan && (!panSig.signaturePresent || panSig.signatureValid)) {
            const numberMatches = !suppliedPanPlain || parsedPan.panHash === hashIdentifier(suppliedPanPlain);
            const nameOk = namesMatch(parsedPan.name, ea.name);
            const dobOk = !parsedPan.dob || !ea.dob || isoDob(parsedPan.dob) === isoDob(ea.dob);
            if (numberMatches && nameOk && dobOk) {
              panStatus = "matched";
              panVerifiedAt = new Date();
            } else {
              panStatus = "mismatch";
              panMismatchWhy.push("Authorised DigiLocker PAN details do not match your verified Aadhaar identity or entered PAN.");
            }
          }
        }
      }

      if (panStatus === "absent" && suppliedPanPlain) {
        const extPan = await checkActivePanService(suppliedPanPlain, ea.name);
        if (extPan === "active_verified") {
          panStatus = "active_verified";
          panVerifiedAt = new Date();
        } else if (extPan === "active_failed") {
          panStatus = "active_failed";
          panMismatchWhy.push("PAN could not be confirmed as active.");
        } else {
          panStatus = "manual_review";
        }
      } else if (panStatus === "absent") {
        panStatus = "manual_review";
      }

      await writeIdentityAudit({
        staffId: user.id,
        actorKind: flow.actorKind,
        event: "pan_checked",
        outcome: panStatus === "mismatch" || panStatus === "active_failed" ? "mismatch" : "ok",
        detailSafe: `Optional PAN verification outcome=${panStatus}`,
      });
    }

    const overallStatus =
      panMismatchWhy.length > 0
        ? "needs_review"
        : addrNeedsProof
          ? "needs_address_proof"
          : "verified";

    await db.staffIdentityVerification.update({
      where: { staffId: user.id },
      data: {
        aadhaarLast4: ea.last4,
        aadhaarVerifiedAt: new Date(),
        aadhaarVerifiedBy: "DigiLocker",
        aadhaarIssuerId: xmlCheck.issuerId || "in.gov.uidai",
        aadhaarSignatureValid: xmlCheck.signatureValid,
        panOptionalProvided: panSupplied,
        panMasked,
        panStatus,
        panIssuerId,
        panSignatureValid,
        panVerifiedAt,
        addressStatus: nextAddressStatus,
        addressSource: ea.address ? "digilocker_eaadhaar" : userDetails?.address ? "digilocker_address" : "",
        digilockerSubHash: userDetails?.digilockerIdHash ?? "",
        overallStatus,
      },
    });

    if (flow.actorKind === "team") {
      await db.hrProfile.updateMany({
        where: { staffId: user.id },
        data: { aadhaarVerifiedAt: new Date(), aadhaarVerifiedBy: "DigiLocker" },
      });
    }

    await writeIdentityAudit({
      staffId: user.id,
      actorKind: flow.actorKind,
      event: "identity_checked",
      outcome: "ok",
      consentedScopes: [...grantedScopes].join(" "),
      detailSafe: `Aadhaar verified XXXX XXXX ${ea.last4}; address=${nextAddressStatus}; pan=${panStatus}`,
    });

    const combinedWhy = [...panMismatchWhy, ...(addrNeedsProof ? [addrComp.reason] : [])];
    return {
      staffId: user.id,
      actorKind: flow.actorKind,
      result: panMismatchWhy.length > 0 ? "review" : addrNeedsProof ? "needs_address_proof" : "verified",
      why: combinedWhy,
      addressStatus: nextAddressStatus,
      panStatus,
      aadhaarSignatureValid: xmlCheck.signatureValid,
      tokenRevoked: false,
    };
  } finally {
    tokenRevoked = await revokeDigiLockerTokens(cfg, accessToken, refreshToken);
    await db.staffIdentityVerification
      .updateMany({
        where: { staffId: user.id },
        data: { ...(tokenRevoked ? { lastTokenRevokedAt: new Date() } : {}) },
      })
      .catch(() => {});
    await writeIdentityAudit({
      staffId: user.id,
      actorKind: flow.actorKind,
      event: "token_revoked",
      outcome: tokenRevoked ? "ok" : "error",
      detailSafe: tokenRevoked ? "DigiLocker token revoked after check" : "Token revoke endpoint unavailable or failed",
    }).catch(() => {});
  }
}

/** Updates a team member's or reference partner's declared current residential address. */
export async function saveDeclaredCurrentAddress(staffId: string, actorKind: ActorKind, rawAddress: string) {
  const addr = rawAddress.trim().slice(0, 500);
  if (addr.length < 10) {
    throw new UserError("Enter your complete current residential address (at least 10 characters with PIN code).");
  }
  await db.staffIdentityVerification.upsert({
    where: { staffId },
    create: {
      staffId,
      actorKind,
      declaredCurrentAddress: addr,
      addressStatus: "pending",
      overallStatus: "pending",
    },
    update: {
      declaredCurrentAddress: addr,
      // Re-require verification if declared current address changes after a prior match
      addressStatus: "pending",
      overallStatus: "pending",
    },
  });
  if (actorKind === "team") {
    await db.hrProfile.updateMany({ where: { staffId }, data: { address: addr } });
  }
  await writeIdentityAudit({
    staffId,
    actorKind,
    event: "address_declared_updated",
    outcome: "ok",
    detailSafe: "Applicant declared current address saved",
  });
}

export async function getIdentityVerificationSummary(staffId: string) {
  return db.staffIdentityVerification.findUnique({ where: { staffId } });
}
