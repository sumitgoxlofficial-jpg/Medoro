"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHead } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { useActionToast } from "@/components/ui/toast";
import { ORG_TYPES } from "@/domain/hms/org/contracts";
import { bootstrapOrgAction } from "./actions";

export function BootstrapOrgView({ branches }: { branches: { id: string; name: string; code: string }[] }) {
  const router = useRouter();
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [f, setF] = useState({
    orgCode: "",
    orgName: "",
    legalName: "",
    orgType: "general",
    registrationNo: "",
    hospitalCode: "MAIN",
    hospitalName: "",
    city: "",
    state: "",
    bedCapacity: "250",
    branchId: branches[0]?.id ?? "",
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await bootstrapOrgAction({
        orgCode: f.orgCode,
        orgName: f.orgName,
        legalName: f.legalName || undefined,
        orgType: f.orgType,
        registrationNo: f.registrationNo || undefined,
        firstHospital: {
          code: f.hospitalCode,
          name: f.hospitalName,
          city: f.city || undefined,
          state: f.state || undefined,
          bedCapacity: Number(f.bedCapacity) || 0,
          branchId: f.branchId || null,
        },
      });
      if (toastR(r)) router.refresh();
    });
  };

  return (
    <Card className="max-w-2xl">
      <CardHead
        title="Initialize Hospital Organization"
        sub="Creates your top-level HMS organization, first hospital unit, and default clinical departments without affecting existing Pharmacy data."
        right={<Building2 size={20} className="text-teal" />}
      />
      <form onSubmit={submit} className="px-4 pb-5 flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Organization Code *" hint="Used as UHID prefix (e.g. BGH)">
            <Input value={f.orgCode} onChange={(e) => setF({ ...f, orgCode: e.target.value.toUpperCase() })} placeholder="BGH" required />
          </Field>
          <Field label="Organization Name *">
            <Input value={f.orgName} onChange={(e) => setF({ ...f, orgName: e.target.value })} placeholder="Bokaro General Hospital Group" required />
          </Field>
          <Field label="Organization Type">
            <Select value={f.orgType} onChange={(e) => setF({ ...f, orgType: e.target.value })}>
              {ORG_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.toUpperCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Registration / Licence No.">
            <Input value={f.registrationNo} onChange={(e) => setF({ ...f, registrationNo: e.target.value })} placeholder="CEA / State Reg No." />
          </Field>
        </div>
        <div className="border-t border-line-soft pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Primary Hospital Code *">
            <Input value={f.hospitalCode} onChange={(e) => setF({ ...f, hospitalCode: e.target.value.toUpperCase() })} required />
          </Field>
          <Field label="Primary Hospital Name *">
            <Input value={f.hospitalName} onChange={(e) => setF({ ...f, hospitalName: e.target.value })} placeholder="Main 1,000-Bed Campus" required />
          </Field>
          <Field label="City">
            <Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
          </Field>
          <Field label="State">
            <Input value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} />
          </Field>
          <Field label="Bed Capacity">
            <Input type="number" min={0} value={f.bedCapacity} onChange={(e) => setF({ ...f, bedCapacity: e.target.value })} />
          </Field>
          <Field label="Link to Pharmacy Branch (Optional)">
            <Select value={f.branchId} onChange={(e) => setF({ ...f, branchId: e.target.value })}>
              <option value="">None</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" disabled={pending}>
            {pending ? "Initializing…" : "Initialize HMS Organization"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
