import "server-only";
import { z } from "zod";

// Start the lifetime before the round trip. Check it again at each use,
// including after any database lock or bridge probe.
export function sessionToken(raw: unknown, started: number) {
  const parsed = z.object({ accessToken: z.string().trim().min(1), expiresIn: z.number().int().positive() }).parse(raw);
  const expires = started + parsed.expiresIn * 1000;
  return () => {
    if (!Number.isSafeInteger(expires) || Date.now() >= expires) throw Error("Expired gateway session");
    return parsed.accessToken;
  };
}
