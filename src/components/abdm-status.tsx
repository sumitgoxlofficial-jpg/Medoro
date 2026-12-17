import { AbdmConnection } from "./abdm-connection";
import { configuration, sandbox, products, type Product } from "@/server/abdm/config";
import { db } from "@/server/db";

export async function AbdmStatus({ product, tenantId, facilityId }: { product: Product; tenantId: string; facilityId?: string }) {
  const config = configuration(product);
  const facilities = process.env.ABDM_SANDBOX_SERVICE !== "true" ? [] : product === "hospital"
    ? await db.hospital.findMany({ where: { tenantId, active: true }, select: { id: true, name: true } })
    : facilityId ? await db.branch.findMany({ where: { id: facilityId, tenantId, active: true }, select: { id: true, name: true } }) : [];
  const stats = await db.abdmSession.groupBy({ by: ["status"], where: { tenantId, product, facilityId }, _count: true });
  const count = (status: string) => stats.find(s => s.status === status)?._count ?? 0;
  return (
    <section className="app-card rounded-xl border border-line bg-white p-4 text-[13px]">
      <h2 className="font-semibold text-[15px]">ABDM sandbox · {products[product].name}</h2>
      <p className="text-muted">{products[product].application} · Credentials {config.credentials ? "present" : "missing"} ·
        {" "}{config.enabled ? "Restricted to configured test facilities" : "Connection disabled"}</p>
      <dl className="my-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
        {["linked", "pending", "failed", "expired"].map(s => <div key={s}><dt className="capitalize text-muted">{s}</dt><dd className="text-lg font-semibold">{count(s)}</dd></div>)}
      </dl>
      <p>Local identity attempts only. NHA milestones are unconfirmed. Record exchange is off.</p>
      {facilities.map(f => <div key={f.id} className="mt-3 border-t border-line pt-3">
        <p className="font-semibold">{f.name}</p>
        {sandbox({ product, tenantId, facilityId: f.id })
          ? <AbdmConnection facilityId={f.id} />
          : <p className="text-muted break-all">Facility configuration for Render <code>{product}:{tenantId}:{f.id}</code></p>}
      </div>)}
    </section>
  );
}
