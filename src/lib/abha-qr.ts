import { z } from "zod";
import { abhaNumber } from "./abha";

// Untrusted, unsigned QR fields are only a typing aid for sandbox registration.
// Do not accept arbitrary fields from the payload as registration parameters.
const text = z.string().trim().min(1).max(80).regex(/^[\p{L}\p{M} .'-]+$/u);
const number = abhaNumber.transform(n => n.replaceAll("-", ""));
const address = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{1,64}@sbx$/);
const mobile = z.string().trim().regex(/^(?:\+91)?[6-9]\d{9}$/).transform(s => s.slice(-10));
const genders = { M: "male", F: "female", O: "other", MALE: "male", FEMALE: "female", OTHER: "other" } as const;

export function readAbhaQr(raw: string) {
  if (raw.length > 4096) throw new Error("Invalid QR size");
  const fields = z.record(z.string(), z.unknown()).parse(JSON.parse(raw));
  const identifiers = [fields.ABHANumber, fields.abhaNumber, fields.hidn, fields.healthIdNumber]
    .filter(v => v != null).map(v => number.parse(v));
  if (new Set(identifiers).size !== 1) throw new Error("Missing or conflicting ABHA numbers");
  const addresses = [fields.abhaAddress, fields.preferredAbhaAddress, fields.hid, fields.healthId]
    .filter(v => v != null && v !== "").map(v => address.parse(v));
  if (new Set(addresses).size > 1) throw new Error("Conflicting addresses");
  const name = text.parse(fields.name ?? fields.fullName).replace(/\s+/g, " ");
  const [firstName, ...rest] = name.split(" ");
  const gender = String(fields.gender ?? "").toUpperCase();
  const dob = fields.dob || fields.dateOfBirth;
  const iso = dob ? z.iso.date().parse(String(dob).replace(/^(\d{2})[-/](\d{2})[-/](\d{4})$/, "$3-$2-$1")) : "";
  if (iso && iso > new Date().toISOString().slice(0, 10)) throw new Error("Invalid birth date");
  return {
    firstName, lastName: rest.join(" "), abhaNumber: identifiers[0], abhaAddress: addresses[0] ?? "",
    phone: fields.mobile ? mobile.parse(fields.mobile) : "", dob: iso,
    gender: Object.hasOwn(genders, gender) ? genders[gender as keyof typeof genders] : "unknown",
  };
}

export async function decodeAbhaQr(pixels: Uint8ClampedArray, width: number, height: number) {
  const { default: decode } = await import("jsqr");
  const code = decode(pixels, width, height);
  if (!code) throw new Error("QR not found");
  return readAbhaQr(code.data);
}
