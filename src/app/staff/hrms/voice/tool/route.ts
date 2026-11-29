import { UserError } from "@/server/action";
import { log } from "@/server/log";
import { limited } from "@/server/ratelimit";
import { getReadyMe } from "@/staff/hrms/auth";
import { runVoiceTool } from "@/staff/hrms/voice/tools";
import { VoiceToolError } from "@/staff/hrms/voice/schema";

export const dynamic = "force-dynamic";
const sameHost = (origin: string, host: string | null) => { try { return new URL(origin).host === host; } catch { return false; } };
const NO_STORE = { "cache-control": "no-store" };

/**
 * One voice-assistant tool call, run for the signed-in employee. The browser calls this when the AI host asks for a tool; the
 * employee is whoever the session cookie says, so there is no employee id to forge, and the AI host never holds HRMS credentials.
 */
export async function POST(req: Request) {
  const me = await getReadyMe();
  if (!me) return Response.json({ ok: false, error: "Sign in again." }, { status: 401, headers: NO_STORE });
  const origin = req.headers.get("origin");
  if (origin && !sameHost(origin, req.headers.get("host"))) return Response.json({ ok: false, error: "Not allowed." }, { status: 403, headers: NO_STORE });
  const slow = await limited("voiceTool", me.id);
  if (slow) return slow;
  const body = await req.json().catch(() => null);
  try {
    return Response.json({ ok: true, data: await runVoiceTool(me, body?.name, body?.args) }, { headers: NO_STORE });
  } catch (e) {
    if (e instanceof UserError || e instanceof VoiceToolError) return Response.json({ ok: false, error: e.message }, { headers: NO_STORE });
    log.error("voice tool failed", { err: e });
    return Response.json({ ok: false, error: "That didn’t work." }, { status: 500, headers: NO_STORE });
  }
}
