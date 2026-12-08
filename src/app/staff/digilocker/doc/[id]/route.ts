import { getStaff } from "@/staff/auth";
import { partnerAddressProofFile } from "@/staff/partners";

export const dynamic = "force-dynamic";

/** Private authenticated download for reference partner current-address proof. No public URLs. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getStaff();
  if (!s || (s.role !== "partner" && s.role !== "super_admin")) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const f = await partnerAddressProofFile(s, id);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.bytes), {
    headers: {
      "content-type": f.type,
      "content-disposition": `inline; filename="${f.name.replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
    },
  });
}
