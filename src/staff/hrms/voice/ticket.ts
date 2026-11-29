import "server-only";
import { createHmac, randomBytes } from "node:crypto";

// Session tickets for the live voice call. Same format and key as ai-service/app/realtime/ticket.py:
//   ticket = b64url(json) + "." + b64url(HMAC-SHA256(key, b64url(json))),  key = HMAC-SHA256(AI_HR_SERVICE_TOKEN, "medoro-voice-ticket-v1")
// The AI host learns an opaque subject and a first name; never an employee id, session or HRMS data.

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function deriveKey(token: string): Buffer {
  if (token.length < 24) throw new Error("service token too short");
  return createHmac("sha256", token).update("medoro-voice-ticket-v1").digest();
}

export type TicketClaims = { sub: string; name: string; lang: "hinglish" | "hindi" | "english" | "roman_hindi"; exp: number; nonce: string };

export function signTicket(token: string, c: { staffId: string; firstName: string; lang?: TicketClaims["lang"]; ttlS?: number; now?: number }): string {
  const now = c.now ?? Date.now();
  const claims: TicketClaims = {
    // opaque: a keyed hash of the staff id, so the AI host can tell sessions apart without learning who the employee is
    sub: createHmac("sha256", deriveKey(token)).update("sub:" + c.staffId).digest("base64url").slice(0, 16),
    name: c.firstName.slice(0, 40), lang: c.lang ?? "hinglish", exp: Math.floor(now / 1000) + (c.ttlS ?? 60), nonce: randomBytes(12).toString("base64url"),
  };
  const body = b64(JSON.stringify(claims));
  return body + "." + b64(createHmac("sha256", deriveKey(token)).update(body).digest());
}
