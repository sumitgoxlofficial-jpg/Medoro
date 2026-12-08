import { getReadyMe } from "@/staff/hrms/auth";
import { chatImage } from "@/staff/hrms/chat";

export const dynamic = "force-dynamic";

/** A picture or document sent in a chat, for the people in that conversation (and the super admin through review). Never cached. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getReadyMe([], { partner: true });
  if (!me) return new Response("Sign in first.", { status: 401 });
  const img = await chatImage(me, (await params).id);
  if (!img) return new Response("Not found.", { status: 404 });
  return new Response(new Uint8Array(img.bytes), { headers: { "content-type": img.type, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "content-disposition": img.name ? `attachment; filename="${img.name.replace(/[^\x20-\x7e]|"/g, "_")}"; filename*=UTF-8''${encodeURIComponent(img.name)}` : "inline" } });
}
