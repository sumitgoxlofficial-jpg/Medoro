"use client";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/field";

export function RangeForm({ pharmacies, pharmacyId, from, to }: { pharmacies: { id: string; name: string }[]; pharmacyId: string; from: string; to: string }) {
  const router = useRouter();
  const go = (p: Record<string, string>) => { const sp = new URLSearchParams({ pharmacyId, from, to, ...p }); router.push(`/pharmacy/reports?${sp}`); };
  return (
    <Card className="p-3 flex flex-wrap gap-2 items-center">
      {pharmacies.length > 1 ? <Select value={pharmacyId} onChange={(e) => go({ pharmacyId: e.target.value })} className="w-[220px]">{pharmacies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select> : null}
      <Input type="date" value={from} onChange={(e) => go({ from: e.target.value })} className="w-[160px]" />
      <span className="text-faint text-[13px]">to</span>
      <Input type="date" value={to} onChange={(e) => go({ to: e.target.value })} className="w-[160px]" />
    </Card>
  );
}
