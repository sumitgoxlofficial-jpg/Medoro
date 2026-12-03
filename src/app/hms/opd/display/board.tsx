"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardHead } from "@/components/ui/card";

type LiveToken = {
  id: string;
  tokenNo: string;
  status: string;
  roomNo: string | null;
  estimatedWaitMinutes: number;
  patient: { uhid: string; fullName: string };
  doctor: { fullName: string };
  department: { code: string; name: string };
};

export function OpdQueueBoard({ dateIso, tokens }: { dateIso: string; tokens: LiveToken[] }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(id);
  }, [router]);

  const active = tokens.filter((t) => t.status === "called" || t.status === "in_consultation");
  const waiting = tokens.filter((t) => t.status === "waiting");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <Card className="p-4">
        <CardHead title="Now Serving / Called" sub={`Auto-refreshes every 10s · ${dateIso}`} className="px-0 pt-0" />
        <div className="space-y-3">
          {active.length === 0 ? (
            <div className="text-[14px] text-faint py-8 text-center">No tokens currently called.</div>
          ) : (
            active.map((t) => (
              <div key={t.id} className="border-2 border-teal rounded-xl p-4 flex items-center justify-between bg-teal-tint/30">
                <div>
                  <div className="text-[24px] font-mono font-bold text-teal">{t.tokenNo}</div>
                  <div className="text-[14px] font-semibold">{t.patient.fullName}</div>
                  <div className="text-[12.5px] text-muted">{t.department.name} · Dr {t.doctor.fullName}</div>
                </div>
                <div className="text-right">
                  <Badge tone={t.status === "in_consultation" ? "green" : "amber"}>{t.status.replace("_", " ")}</Badge>
                  <div className="text-[14px] font-semibold mt-1">{t.roomNo ?? "OPD Room"}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="p-4">
        <CardHead title={`Waiting Queue (${waiting.length})`} sub="Priority-ordered next tokens" className="px-0 pt-0" />
        <div className="space-y-2">
          {waiting.length === 0 ? (
            <div className="text-[14px] text-faint py-8 text-center">Waiting queue is empty.</div>
          ) : (
            waiting.map((t) => (
              <div key={t.id} className="border border-line rounded-lg px-3.5 py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-mono font-bold text-[16px] text-ink-strong mr-3">{t.tokenNo}</span>
                  <span className="font-medium">{t.patient.fullName}</span>
                  <span className="text-[12px] text-muted ml-2">→ Dr {t.doctor.fullName}</span>
                </div>
                <span className="text-[13px] font-medium text-muted">~{t.estimatedWaitMinutes} min</span>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
