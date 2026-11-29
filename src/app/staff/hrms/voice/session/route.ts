import { getReadyMe } from "@/staff/hrms/auth";
import { db } from "@/server/db";
import { limited } from "@/server/ratelimit";
import { serviceConfig } from "@/staff/hrms/ai-hr/ai-client";
import { signTicket } from "@/staff/hrms/voice/ticket";

export const dynamic = "force-dynamic";
const sameHost = (origin: string, host: string | null) => { try { return new URL(origin).host === host; } catch { return false; } };
const NO_STORE = { "cache-control": "no-store" };

/**
 * Starts a live voice call: checks the signed-in employee, the AI-conversation consent and the AI host, then returns the
 * WebSocket address and a 60-second, single-use ticket. The browser connects straight to the AI host with it.
 * AI_HR_PUBLIC_WS_URL is the address the BROWSER uses (wss://ai.example.com/realtime), not the server-to-server one.
 */
export async function POST(req: Request) {
  const me = await getReadyMe();
  if (!me) return Response.json({ error: "Sign in again." }, { status: 401, headers: NO_STORE });
  const origin = req.headers.get("origin");
  if (origin && !sameHost(origin, req.headers.get("host"))) return Response.json({ error: "Not allowed." }, { status: 403, headers: NO_STORE });
  const cfg = serviceConfig(), ws = (process.env.AI_HR_PUBLIC_WS_URL ?? "").trim();
  if (!cfg || !/^wss?:\/\//.test(ws)) return Response.json({ error: "Live voice isn’t set up on this server yet.", code: "not_configured" }, { status: 503, headers: NO_STORE });
  if ((await db.aiHrConsent.findUnique({ where: { staffId: me.id } }))?.status === "stopped") return Response.json({ error: "You have turned AI conversations off.", code: "consent_off" }, { status: 403, headers: NO_STORE });
  const slow = await limited("voiceSession", me.id);
  if (slow) return slow;
  const lang = (await req.json().catch(() => ({})))?.lang;
  const ticket = signTicket(cfg.token, { staffId: me.id, firstName: me.first, lang: ["hinglish", "hindi", "english", "roman_hindi"].includes(lang) ? lang : "hinglish" });
  return Response.json({ wsUrl: ws, ticket, expiresIn: 60 }, { headers: NO_STORE });
}
