import { handleHmsWhatsAppWebhook, verifyHmsWebhookSubscription } from "@/domain/hms/whatsapp/automation";

export const dynamic = "force-dynamic";

/** Official Meta Cloud API webhook for Medoro HMS patient WhatsApp automation. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (
    u.searchParams.get("hub.mode") === "subscribe" &&
    (await verifyHmsWebhookSubscription(u.searchParams.get("hub.verify_token") ?? ""))
  ) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 1_000_000) return new Response("Too large", { status: 413 });
  try {
    await handleHmsWhatsAppWebhook(raw, req.headers.get("x-hub-signature-256"));
    return new Response("ok", { status: 200 });
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
}
