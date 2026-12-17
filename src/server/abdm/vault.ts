import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

export function fingerprint(key: Buffer, ...parts: string[]) {
  return createHmac("sha256", key).update(JSON.stringify(parts)).digest("hex");
}

export function seal(key: Buffer, context: string, value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context));
  const bytes = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString("base64");
}

export function open(key: Buffer, context: string, sealed: string) {
  const raw = Buffer.from(sealed, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([cipher.update(raw.subarray(28)), cipher.final()]).toString("utf8");
}
