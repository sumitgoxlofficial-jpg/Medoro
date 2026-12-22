import { notifyContext, resetContext, updateEnabled } from "./context-update";
import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/server/db";
import { authorize, type Ctx } from "@/server/context";
import { hit, userKey } from "@/server/ratelimit";
import { authorizeHospitalScope, logPatientAccess } from "@/domain/hms/context";
import { getHmsCtx } from "@/domain/hms/next-context";
import { abhaNumber, sandboxAddressName } from "@/lib/abha";
import { zId } from "@/lib/id";
import { sandbox } from "./config";
import { resendLocked, resendOtp } from "./resend";
import { enrolFixture } from "./enrol";
import { IncorrectRecoveryCode, mobileLogin, methodSchema } from "./gateway";
import { canRequestHiu, clearHiu, requestHiu } from "./hiu";
import { careEnabled, requestCare } from "./care";
import { callbackHip, generateLink } from "./link-token";
import { fingerprint, open, seal } from "./vault";

const base = z.strictObject({ id: zId(), product: z.enum(["hospital", "pharmacy"]) });
export const command = z.discriminatedUnion("action", [
  base.extend({ action: z.literal("init-consent"), consent: z.literal(true) }),
  base.extend({ action: z.literal("poll-consent") }),
  base.extend({ action: z.literal("fetch-consent") }),
  base.extend({ action: z.literal("notify-context"), consent: z.literal(true) }),
  base.extend({ action: z.literal("link-care"), consent: z.literal(true) }),
  base.extend({ action: z.literal("generate-link"), consent: z.literal(true),
    gender: z.enum(["M", "F", "O", "D", "T", "U"]), yearOfBirth: z.number().int().min(1900).max(new Date().getUTCFullYear()) }),
  base.extend({ action: z.literal("choose-address"), challenge: z.uuid(), local: sandboxAddressName, consent: z.literal(true) }),
  base.extend({ action: z.literal("skip-address"), challenge: z.uuid() }),
  base.extend({ action: z.literal("enrol"), consent: z.literal(true) }),
  base.extend({ action: z.literal("enrol-confirm"), challenge: z.uuid(), otp: z.string().regex(/^\d{6}$/) }),
  base.extend({ action: z.literal("status") }),
  base.extend({ action: z.literal("unlink"), confirmed: z.literal(true) }),
  base.extend({ action: z.literal("confirm-mobile"), challenge: z.uuid(), consent: z.literal(true),
    contact: z.strictObject({ mobile: z.string().trim().max(32), email: z.string().trim().max(254).pipe(z.union([z.literal(""),z.email()])),
      address: z.string().trim().max(500), state: z.string().trim().max(100),
      district: z.string().trim().max(100), city: z.string().trim().max(100) }) }),
  base.extend({ action: z.literal("find-mobile"), consent: z.literal(true) }),
  base.extend({ action: z.literal("pick-mobile"), challenge: z.uuid(), position: z.number().int().min(0).max(49) }),
  base.extend({ action: z.literal("verify-mobile"), challenge: z.uuid(), otp: z.string().regex(/^\d{6}$/) }),
  base.extend({ action: z.literal("send"), consent: z.literal(true),
    method: methodSchema.optional(), address: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{1,64}@sbx$/).optional(),
    number: abhaNumber }),
  base.extend({ action: z.literal("resend"), challenge: z.uuid() }),
  base.extend({ action: z.literal("cancel"), challenge: z.uuid() }),
  base.extend({ action: z.literal("verify"), challenge: z.uuid(), otp: z.string().regex(/^\d{6}$/) }),
]);

export async function identity(ctx: Ctx, input: z.infer<typeof command>) {
  const { tenantId, userId: actorId } = ctx;
  const { product, id } = input;
  if (ctx.readOnly || ctx.realRole !== ctx.role || ctx.locked || ctx.moved || ctx.mustMove ||
      !await db.tenant.findFirst({ where: { id: tenantId, product }, select: { id: true } })) throw new Error("Denied");
  const person = await (async () => {
    if (product === "hospital") {
      const hms = await getHmsCtx();
      if (!hms || hms.tenantId !== tenantId || hms.userId !== actorId) throw new Error("Denied");
      const p = await db.patient.findFirstOrThrow({ where: { tenantId, id, status: "active" },
        select: { registeredHospitalId: true, phone: true, fullName: true, abhaNumber: true } });
      await authorizeHospitalScope(db, hms, { perm: "hms.patient.edit", hospitalId: p.registeredHospitalId, write: true });
      return { facilityId: p.registeredHospitalId, name: p.fullName, phone: p.phone, number: p.abhaNumber };
    }
    authorize(ctx, "payments");
    authorize(ctx, "sale");
    if (!ctx.branches.some(b => b.id === ctx.branchId)) throw new Error("Denied");
    const c = await db.customer.findFirstOrThrow({ where: { tenantId, id, erasedAt: null }, select: { name: true, phone: true } });
    return { facilityId: ctx.branchId, name: c.name, phone: c.phone, number: null };
  })();
  const { facilityId, name } = person;
  const scope = { product, tenantId, facilityId };
  const config = sandbox(scope);
  if (!config) throw new Error("Disabled");
  const { key } = config;
  const subject = { ...scope, ...(product === "hospital" ? { patientId: id, hospitalId: facilityId } : { customerId: id, branchId: facilityId }) };
  const mobile = person.phone?.replace(/[ -]/g, "").replace(/^\+91/, "") ?? "";
  const prefix = [product, tenantId, facilityId];
  const binding = fingerprint(key, "subject", ...prefix, id, name, mobile, person.number ?? "");
  const active = await db.abdmSession.findFirst({ where: { ...subject, status: "linked" } });
  const test = !active && !person.number ? enrolFixture(scope, id, name, mobile) : null;
  if (input.action === "status") {
    let canRequest = false;
    if (active?.sealed && active.binding === binding) {
      try {
        const saved = JSON.parse(open(key, JSON.stringify([...prefix, id, active.id]), active.sealed));
        canRequest = !!saved.address && !!callbackHip(scope);
      } catch { /* A configuration issue must never prevent unlinking. */ }
    }
    const canHiu = active?.careStatus === "linked" && active.binding === binding && canRequestHiu(scope, id, actorId);
    const expired = active?.hiuErase && active.hiuErase <= new Date();
    const pending = active?.hiuUntil && active.hiuUntil > new Date();
    return { canHiu, hiuStatus: canHiu ? (expired ? "EXPIRED" : pending ? "PENDING" :
      active.hiuStatus === "PENDING" ? "UNCONFIRMED" : active.hiuStatus) : null,
      fetchStatus: canHiu && !expired && active.hiuStatus === "GRANTED" ?
        (active.fetchUntil && active.fetchUntil <= new Date() ? "timeout" : active.fetchStatus) : null,
      canNotify: canRequest && active?.careStatus === "linked" && updateEnabled(scope, id),
      contextStatus: active?.contextStatus === "pending" && active.contextUntil && active.contextUntil <= new Date()
        ? "unconfirmed" : active?.contextStatus,
      canCare: canRequest && careEnabled(scope, id),
      careStatus: (active?.careStatus === "pending" || active?.careStatus === "wallet") && active.careUntil && active.careUntil <= new Date() ? "unconfirmed" : active?.careStatus,
      canEnrol: !!test, canRequest, linkStatus: active?.linkExpires && active.linkExpires <= new Date() ? "expired" : active?.linkResult,
      linked: !!active, changed: !!active && active.binding !== binding };
  }
  if (input.action === "init-consent" || input.action === "poll-consent" || input.action === "fetch-consent") {
    if (!active || active.binding !== binding) throw Error("Verify again");
    if (!(await hit({ name: "abdmHiu", limit: 10, windowSec: 900, what: "consent requests" }, userKey(ctx))).ok) return { limited: true };
    return requestHiu(scope, id, actorId, active.id, binding, input.action === "init-consent" ? "init" : input.action === "fetch-consent" ? "fetch" : "status");
  }
  if (input.action === "notify-context") {
    if (!active || active.binding !== binding) throw Error("Verify again");
    if (!(await hit({ name: "abdmContext", limit: 5, windowSec: 900, what: "context updates" }, userKey(ctx))).ok) return { limited: true };
    return notifyContext(scope, id, active.id, binding);
  }
  if (input.action === "link-care") {
    if (!active || active.binding !== binding) throw Error("Verify again");
    if (!(await hit({ name: "abdmCare", limit: 5, windowSec: 900, what: "care links" }, userKey(ctx))).ok) return { limited: true };
    return requestCare(scope, id, active.id, binding);
  }
  if (input.action === "generate-link") {
    if (!active?.sealed || active.binding !== binding) throw new Error("Verify again");
    const saved = z.object({ number: z.string().regex(/^\d{14}$/), address: z.string().min(1) })
      .parse(JSON.parse(open(key, JSON.stringify([...prefix, id, active.id]), active.sealed)));
    if (!(await hit({ name: "abdmLink", limit: 5, windowSec: 900, what: "link tokens" }, userKey(ctx))).ok) return { limited: true };
    return generateLink(scope, active.id, binding, { ...saved, name, gender: input.gender, yearOfBirth: input.yearOfBirth });
  }
  if (input.action === "unlink") {
    await db.$transaction(async tx => {
      await tx.abdmSession.updateMany({ where: { ...subject, status: { in: ["linked", "pending", "sending", "verifying"] } },
        data: { status: "withdrawn", ...clearHiu, ...resetContext, careRequest: null, careReceipt: null, careStatus: null, careUntil: null, linkReceipt: null, linkSecret: null, linkRequest: null, linkExpires: null, linkResult: null, lookup: null, sealed: null, binding: null } });
      await tx.abdmWallet.deleteMany({ where: { session: { ...subject, status: "withdrawn" } } });
      await tx.abdmSession.create({ data: { ...subject, actorId, status: "unlink", expiresAt: new Date() } });
    });
    return { linked: false };
  }
  if (active) throw new Error("Unavailable");
  const context = (challenge: string) => JSON.stringify([...prefix, id, actorId, ctx.sessionId, binding, challenge]);
  if (input.action === "confirm-mobile") {
    const where = { ...subject, actorId, binding, id: input.challenge, status: "pending", expiresAt: { gt: new Date() } };
    const row = await db.abdmSession.findFirstOrThrow({ where });
    const reviewed = z.object({ kind: z.literal("review"), number: abhaNumber, address: z.string() })
      .parse(JSON.parse(open(key, context(row.id), row.sealed!)));
    const lookup = fingerprint(key, "number", ...prefix, reviewed.number);
    const sealed = seal(key, JSON.stringify([...prefix, id, row.id]), JSON.stringify({
      number: reviewed.number, address: reviewed.address, contact: input.contact }));
    await db.abdmSession.update({ where: { ...where, sealed: row.sealed, expiresAt: { gt: new Date() } },
      data: { status: "linked", lookup, sealed } });
    return { linked: true };
  }
  if (input.action === "find-mobile" || input.action === "pick-mobile" || input.action === "verify-mobile") {
    if (!/^[6-9]\d{9}$/.test(mobile)) throw Error("Invalid saved mobile");
    const expiresAt = new Date(Date.now() + 300000);
    if (input.action === "find-mobile") {
      for (const bucket of [userKey(ctx),fingerprint(key,"search-mobile",mobile)]) {
        if (!(await hit({ name: "abdmFind", limit: 5, windowSec: 900, what: "ABHA searches" },bucket)).ok)
          return { limited: true };
      }
      const challenge = randomUUID();
      const found = await (await mobileLogin(scope, challenge)).findByMobile(mobile);
      if (!found) return { profiles: [] };
      const profiles = found.choices.map(c => ({ suffix: c.mask.slice(-2), initial: Array.from(c.name)[0] }));
      const labels = profiles.map(p => p.initial.toLowerCase() + p.suffix);
      if (new Set(labels).size !== labels.length) return { ambiguous: true };
      await db.abdmSession.create({ data: { ...subject, id: challenge, actorId, binding, status: "pending",
        expiresAt, sealed: seal(key, context(challenge), JSON.stringify({ kind: "search", ...found })) } });
      return { challenge, profiles };
    }
    const challenge = input.challenge;
    const where = { ...subject, actorId, binding, id: challenge, status: "pending", expiresAt: { gt: new Date() } };
    const row = await db.abdmSession.findFirstOrThrow({ where });
    const saved = JSON.parse(open(key, context(challenge), row.sealed!));
    const pick = input.action === "pick-mobile";
    if (saved.kind !== (pick ? "search" : "selected")) throw Error("Wrong step");
    if (pick) {
      if (await resendLocked(key, "login", mobile)) return { stopped: true };
      for (const bucket of [userKey(ctx), fingerprint(key, "identifier", mobile)]) {
        if (!(await hit({ name: "abdmOtp", limit: 5, windowSec: 900, what: "ABHA codes" },bucket)).ok)
          return { limited: true };
      }
    }
    const claimed = await db.abdmSession.updateMany({ where: { ...where, sealed: row.sealed },
      data: { status: "verifying", sealed: null } });
    if (!claimed.count) throw Error("Already used");
    const owned = { ...where, status: "verifying" };
    try {
      if (input.action === "pick-mobile") {
        const choice = saved.choices[input.position];
        if (!choice) throw Error("Invalid selection");
        const txnId = await (await mobileLogin(scope, randomUUID())).selectMobile(saved.txnId, choice.index);
        const sealed = seal(key, context(challenge), JSON.stringify({ kind: "selected", txnId, mask: choice.mask }));
        await db.abdmSession.update({ where: { ...owned, expiresAt: { gt: new Date() } },
          data: { status: "pending", sealed, expiresAt } });
        return { challenge };
      }
      const recovered = await (await mobileLogin(scope, randomUUID())).recoverMobile(saved.txnId, input.otp, saved.mask, name);
      if (person.number && person.number.replaceAll("-", "") !== recovered.number) throw Error("Mismatch");
      const lookup = fingerprint(key, "number", ...prefix, recovered.number);
      const prior = await db.abdmSession.findFirst({ where: { ...scope, lookup, status: "linked" },
        select: { patientId: true, customerId: true } });
      if (prior) {
        if (product === "hospital" && prior.patientId) {
          const hms = await getHmsCtx();
          if (!hms || hms.tenantId !== tenantId || hms.userId !== actorId) throw Error("Denied");
          const access = await authorizeHospitalScope(db, hms, { perm: "hms.patient.view",
            hospitalId: facilityId, patientId: prior.patientId });
          await logPatientAccess(db, { tenantId, hospitalId: facilityId, patientId: prior.patientId,
            userId: actorId, userName: hms.userName, accessType: access.via === "break_glass" ? "break_glass" : "search",
            breakGlassId: access.breakGlassId ?? null, resource: "patient_chart", resourceId: prior.patientId,
            reason: "Verified sandbox duplicate link check", ip: hms.ip ?? null });
        }
        const local = product === "hospital" && prior.patientId
          ? await db.patient.findFirst({ where: { tenantId, registeredHospitalId: facilityId, id: prior.patientId, status: "active" },
              select: { fullName: true, phone: true } })
          : product === "pharmacy" && prior.customerId
          ? await db.customer.findFirst({ where: { tenantId, id: prior.customerId, erasedAt: null },
              select: { name: true, phone: true } }) : null;
        await db.abdmSession.update({ where: { ...owned, expiresAt: { gt: new Date() } }, data: { status: "withdrawn", binding: null } });
        const label = local ? ("fullName" in local ? local.fullName : local.name) : "";
        return { duplicate: true, comparison: { verifiedName: recovered.name, suffix: recovered.number.slice(-4),
          localInitial: label?.trim().slice(0,1), phoneSuffix: local?.phone?.slice(-2) } };
      }
      const sealed = seal(key, context(challenge), JSON.stringify({ kind: "review", number: recovered.number, address: recovered.address }));
      await db.abdmSession.update({ where: { ...owned, expiresAt: { gt: new Date() } },
        data: { status: "pending", sealed } });
      return { challenge, review: recovered };
    } catch (error) {
      if (error instanceof IncorrectRecoveryCode && !pick && (saved.failures ?? 0) < 2) {
        const next = randomUUID();
        const sealed = seal(key, context(next), JSON.stringify({ ...saved, failures: (saved.failures ?? 0) + 1 }));
        await db.$transaction([
          db.abdmSession.update({ where: { ...owned, expiresAt: { gt: new Date() } }, data: { status: "failed", binding: null } }),
          db.abdmSession.create({ data: { ...subject, actorId, binding, id: next, sealed, status: "pending", expiresAt: row.expiresAt } }),
        ]);
        return { challenge: next, retryCode: true };
      }
      await db.abdmSession.updateMany({ where: { ...subject, id: challenge, status: "verifying" },
        data: { status: "failed", binding: null } });
      throw Error("Recovery failed");
    }
  }
  if (input.action === "resend") {
    return resendOtp(scope, key, mobile, { ...subject, actorId, binding, id: input.challenge,
      status: "pending", expiresAt: { gt: new Date() } }, context, test);
  }
  if (input.action === "enrol" || input.action === "enrol-confirm" ||
      input.action === "choose-address" || input.action === "skip-address") {
    if (!test) throw new Error("No matching test fixture");
    const marker = fingerprint(key, "enrol-1.4", binding, test.aadhaar, String(test.verifyMobile));
    const state = z.object({ marker: z.literal(marker), txnId: z.string().min(1),
      account: z.object({ number: z.string(), isNew: z.boolean() }).optional() });
    const challenge = randomUUID();
    const expiresAt = new Date(Date.now() + 300000);
    const pending = async (txnId: string, account?: { number: string; isNew: boolean }, mobileTxn?: string) => {
      const sealed = seal(key, context(challenge), JSON.stringify({ marker, txnId, account, mobileTxn }));
      await db.abdmSession.update({ where: { ...subject, id: challenge, status: "sending" }, data: { sealed, status: "pending" } });
      return { challenge, step: account ? "communication" : "aadhaar" };
    };
    if (input.action === "choose-address" || input.action === "skip-address") {
      // Separate encryption context prevents OTP verification or resend from using an address challenge.
      const where = { ...subject, actorId, binding, id: input.challenge, status: "pending", expiresAt: { gt: new Date() } };
      const row = await db.abdmSession.findFirstOrThrow({ where });
      const saved = state.parse(JSON.parse(open(key, context(row.id) + ":address", row.sealed!)));
      if (!saved.account?.isNew) throw Error("Missing enrollment");
      if (input.action === "skip-address") {
        await db.abdmSession.update({ where, data: { status: "created", binding: null, sealed: null } });
        return { enrolled: saved.account };
      }
      if (!(await hit({ name: "abdmAddress", limit: 5, windowSec: 900, what: "address choices" }, marker)).ok)
        return { limited: true };
      await db.abdmSession.update({ where, data: { status: "sending", sealed: null } });
      const claimed = { ...where, status: "sending" };
      try {
        const ok = await (await mobileLogin(scope, challenge)).chooseAddress(saved.txnId, input.local, saved.account.number);
        if (!ok) {
          await db.abdmSession.update({ where: claimed, data: { status: "pending", sealed: row.sealed } });
          return { taken: true };
        }
        await db.abdmSession.update({ where: claimed, data: { status: "created", binding: null } });
        return { enrolled: saved.account, preferredAddress: input.local + "@sbx" };
      } catch {
        await db.abdmSession.updateMany({ where: claimed, data: { status: "failed", binding: null } });
        throw Error("Check address before retrying");
      }
    }
    if (input.action === "enrol") {
      if (await resendLocked(key, "aadhaar", test.aadhaar) ||
          (test.verifyMobile && await resendLocked(key, "communication", test.mobile))) return { stopped: true };
      for (const who of [userKey(ctx), marker]) {
        if (!(await hit({ name: "abdmEnrol", limit: 3, windowSec: 900, what: "test enrolments" }, who)).ok) return { limited: true };
      }
      await db.abdmSession.create({ data: { ...subject, id: challenge, actorId, binding, status: "sending", expiresAt } });
      try {
        return await pending(await (await mobileLogin(scope, challenge)).enrolOtp(test.aadhaar));
      } catch {
        await db.abdmSession.updateMany({ where: { ...subject, id: challenge, status: "sending" }, data: { status: "failed", binding: null } });
        throw new Error("Test enrolment unavailable");
      }
    }
    const where = { ...subject, actorId, binding, id: input.challenge, status: "pending", expiresAt: { gt: new Date() } };
    const row = await db.abdmSession.findFirstOrThrow({ where });
    const saved = state.parse(JSON.parse(open(key, context(row.id), row.sealed!)));
    // Rotate the challenge before each external operation so replay cannot consume the next step.
    await db.abdmSession.update({ where, data: { id: challenge, status: "sending", sealed: null, expiresAt } });
    const claimed = { ...subject, id: challenge, status: "sending" };
    try {
      const api = await mobileLogin(scope, challenge);
      let account = saved.account;
      let txnId: string;
      if (account) txnId = await api.verifyEnrolMobile(saved.txnId, input.otp);
      else {
        const result = await api.enrol(saved.txnId, input.otp, test.mobile, name);
        txnId = result.txnId;
        account = { number: result.number, isNew: result.isNew };
        if (test.verifyMobile && result.isNew) return await pending(await api.enrolOtp(test.mobile, result.txnId), account, result.txnId);
      }
      if (account.isNew) {
        const suggestions = await api.suggestions(txnId).catch(() => null);
        if (suggestions) {
          const sealed = seal(key, context(challenge) + ":address", JSON.stringify({ marker, account, txnId: suggestions.txnId }));
          await db.abdmSession.update({ where: claimed, data: { status: "pending", sealed } });
          return { challenge, choices: suggestions.choices, number: account.number };
        }
      }
      await db.abdmSession.update({ where: claimed, data: { status: account.isNew ? "created" : "existing", binding: null } });
      return { enrolled: account, ...(account.isNew ? { suggestionsUnavailable: true } : {}) };
    } catch {
      await db.abdmSession.updateMany({ where: claimed, data: { status: "failed", binding: null } });
      throw new Error("Check account before retry");
    }
  }
  if (input.action === "send") {
    const number = input.number.replaceAll("-", "");
    const method = input.method ?? "mobile";
    const address = input.address ?? "";
    if ((method.startsWith("abha-address")) !== !!address || (method === "mobile" && !/^[6-9]\d{9}$/.test(mobile))) throw new Error("Invalid identifier");
    const identifier = method === "mobile" ? mobile : method.startsWith("abha-number") ? number : address;
    if (person.number && person.number.replaceAll("-", "") !== number) throw new Error("Mismatch");
    if (await resendLocked(key, "login", identifier)) return { stopped: true };
    for (const subjectKey of [userKey(ctx), fingerprint(key, "identifier", identifier)]) {
      if (!(await hit({ name: "abdmOtp", limit: 5, windowSec: 900, what: "ABHA codes" }, subjectKey)).ok) return { limited: true };
    }
    const challenge = randomUUID();
    await db.abdmSession.create({ data: { ...subject, id: challenge, actorId, binding, status: "sending", expiresAt: new Date(Date.now() + 300000) } });
    try {
      const txn = await (await mobileLogin(scope, challenge, method)).send(identifier);
      const sealed = seal(key, context(challenge), JSON.stringify([txn, number, method, address]));
      await db.abdmSession.update({ where: { id: challenge, ...subject, status: "sending" }, data: { sealed, status: "pending" } });
      return { challenge };
    } catch {
      await db.abdmSession.updateMany({ where: { ...subject, id: challenge, status: "sending" }, data: { status: "failed", binding: null } });
      throw new Error("Send failed");
    }
  }

  // Claim once before making any external call. A failed or uncertain attempt requires fresh consent and OTP.
  const where = { ...subject, actorId, binding, id: input.challenge, status: "pending", expiresAt: { gt: new Date() } };
  const row = await db.abdmSession.findFirstOrThrow({ where });
  if (input.action === "cancel") {
    // Authenticate the original login session before discarding this pending request.
    open(key, context(row.id), row.sealed!);
    const cancelled = await db.abdmSession.updateMany({
      where, data: { status: "withdrawn", sealed: null, binding: null, lookup: null },
    });
    if (!cancelled.count) throw new Error("No longer pending");
    return { cancelled: true };
  }
  const [txn, number, method, address] = z.tuple([z.string(), z.string(), methodSchema, z.string()]).parse(JSON.parse(open(key, context(row.id), row.sealed!)));
  const claimed = await db.abdmSession.updateMany({ where, data: { status: "verifying", sealed: null } });
  if (!claimed.count) throw new Error("Expired");
  try {
    await (await mobileLogin(scope, randomUUID(), method)).confirm(txn, input.otp, number, name, address);
    await db.abdmSession.update({ where: { ...where, status: "verifying", expiresAt: { gt: new Date() } },
      data: { status: "linked", lookup: fingerprint(key, "number", ...prefix, number), sealed: seal(key, JSON.stringify([...prefix, id, row.id]), JSON.stringify({ number, address })) } });
    return { linked: true };
  } catch {
    await db.abdmSession.updateMany({ where: { ...subject, id: row.id, status: "verifying" }, data: { status: "failed", binding: null } });
    throw new Error("Verification failed");
  }
}
