import Image from "next/image";
import { counterBoard } from "@/server/abdm/share";
import { readiness } from "@/server/abdm/readiness";
import { AbdmConnection } from "./abdm-connection";
import { configuration, sandbox, products, type Product } from "@/server/abdm/config";
import { db } from "@/server/db";

async function Counters({ scope }: { scope: { product: Product; tenantId: string; facilityId: string } }) {
  const board = await counterBoard(scope).catch(() => null);
  if (!board?.length) return <p className="text-muted">Scan and Share unavailable. Check the sandbox signing settings, facility mapping and assigned test counters.</p>;
  return <section className="mt-3">
    <h3 className="font-semibold">Scan and Share · Test counters</h3>
    <p>Use the sandbox app and assigned test profiles only. Refresh this page for current tokens.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{board.map(c => <article key={c.id} className="rounded-lg border border-line p-3">
      <h4 className="font-semibold">Counter {c.id}</h4>
      <Image unoptimized width={200} height={200} src={c.qr} alt={"Sandbox registration QR for counter " + c.id} />
      {!c.tokens.length && <p>No active tokens</p>}
      <ul>{c.tokens.map(t => <li key={t.number}>Token {t.number} · {t.delivered ? "Acknowledged" : "Awaiting acknowledgement"}</li>)}</ul>
    </article>)}</div>
    {board.some(c => c.tokens.some(t => !t.delivered)) && <AbdmConnection facilityId={scope.facilityId} retryOnly />}
  </section>;
}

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
      {process.env.ABDM_SANDBOX_SERVICE === "true" && <p className="mt-2">
        Use synthetic records only. Get credentials for this product from the{" "}
        <a className="underline" href="https://sbxai.abdm.gov.in/dashboard/" target="_blank" rel="noreferrer">NHA portal</a>.
        Store secrets only in the isolated Render environment. Enable each feature last.
      </p>}
      {facilities.map(f => {
        const missing = readiness({ product, tenantId, facilityId: f.id });
        return <div key={f.id} className="mt-3 border-t border-line pt-3">
        <p className="font-semibold">{f.name}</p>
        <p className="break-all">Facility configuration for Render <code>{product}:{tenantId}:{f.id}</code></p>
        <p className="break-words">Identity setup · {missing.identity.join(", ") || "Configured locally"}</p>
        <p className="break-words">M2 callback setup · {missing.callback.join(", ") || (missing.identity.length ? "Check after identity setup" : "Configured locally")}</p>
        {sandbox({ product, tenantId, facilityId: f.id })
          ? <><AbdmConnection facilityId={f.id} /><Counters scope={{ product, tenantId, facilityId: f.id }} /></>
          : null}
      </div>; })}
    </section>
  );
}
