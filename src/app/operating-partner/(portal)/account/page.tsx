import { requireOpPartner } from "@/oppartner/auth";
import { Card, Page, fmtDate } from "../../kit";
import { PasswordForm } from "./form";

export const metadata = { title: "Account" };

export default async function Account() {
  const me = await requireOpPartner({ allowPasswordChange: true });
  return (
    <Page title="Account" sub={me.mustChangePassword ? "Welcome! Choose your own password to start using the portal." : `${me.orgName} · ${me.code}`}>
      <Card title="Organisation">
        <dl className="grid grid-cols-[160px_1fr] gap-y-2 text-[13.5px] m-0">
          <dt className="text-[#64748B]">Organisation</dt><dd className="m-0">{me.orgName}</dd><dt className="text-[#64748B]">Representative</dt><dd className="m-0">{me.repName}</dd>
          <dt className="text-[#64748B]">Email</dt><dd className="m-0">{me.email}</dd><dt className="text-[#64748B]">Phone</dt><dd className="m-0">{me.phone || "—"}</dd>
          <dt className="text-[#64748B]">Address</dt><dd className="m-0">{me.address || "—"}</dd><dt className="text-[#64748B]">Agreement</dt><dd className="m-0">{me.agreementRef || "—"} · from {fmtDate(me.effectiveDate)}</dd>
        </dl>
        <p className="text-[12.5px] text-[#64748B] mt-3">To change these details, write to your Medoro partnership manager.</p>
      </Card>
      <Card title={me.mustChangePassword ? "Set your password" : "Change password"}><PasswordForm first={me.mustChangePassword} /></Card>
    </Page>
  );
}
