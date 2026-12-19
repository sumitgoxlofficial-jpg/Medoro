import "server-only";
import { z } from "zod";
import { abhaNumber } from "@/lib/abha";

// Internal decision only. Supply authenticated sandbox profiles and facility-scoped
// candidates. Apply decisions inside the same transaction as the queue lookup.
export const profile = z.object({
  name: z.string().trim().min(1).transform(v => v.normalize("NFC").toLowerCase().replace(/\s+/g, " ")),
  mobile: z.string().trim().transform(v => v.replace(/[ -]/g, "").replace(/^\+91/, "")).pipe(z.string().regex(/^[6-9]\d{9}$/)),
  gender: z.enum(["M","F","T","O","U","D"]),
  number: abhaNumber.transform(v => v.replaceAll("-", "")),
  address: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{1,64}@sbx$/),
});
const id = z.string().trim().min(1);
const input = z.object({
  tenant: id, facility: id, counter: id, incoming: profile,
  candidates: z.array(profile.extend({ tenant: id, facility: id, patient: id, verified: z.boolean() })),
  entries: z.array(z.object({ tenant: id, facility: id, patient: id, counter: id, token: id,
    active: z.boolean(), expiresAt: z.iso.datetime() })),
});

export function planScan(value: z.input<typeof input>, now: number) {
  const data = input.parse(value);
  if (!Number.isFinite(now) || [...data.candidates, ...data.entries].some(
    v => v.tenant !== data.tenant || v.facility !== data.facility)) throw Error("Invalid scan scope");
  const p = data.incoming;
  const possible = data.candidates.filter(c => c.number === p.number || c.address === p.address ||
    (c.mobile === p.mobile && c.name === p.name));
  if (possible.length === 0) return { action: "register" } as const;
  const c = possible[0];
  if (possible.length !== 1 || !c.verified || c.number !== p.number || c.gender !== p.gender ||
    c.name !== p.name || c.mobile !== p.mobile) return { action: "review" } as const;
  const live = data.entries.filter(e => e.active && e.patient === c.patient &&
    e.counter === data.counter && Date.parse(e.expiresAt) > now);
  if (live.length > 1) return { action: "review" } as const;
  const match = { patient: c.patient, updateAddress: c.address !== p.address };
  return live.length ? { action: "reuse", ...match, token: live[0].token } as const :
    { action: "queue", ...match } as const;
}
