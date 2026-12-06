"use client";

import { useMemo, useState } from "react";
import QRCode from "qrcode";
import { CalendarCheck2, CheckCircle2, Printer, Search } from "lucide-react";

type HospitalOpt = { id: string; code: string; name: string; city: string | null; state: string | null; phone: string | null };
type DeptOpt = { id: string; hospitalId: string; code: string; name: string; category: string };
type DocOpt = { id: string; primaryHospitalId: string; departmentId: string | null; fullName: string; specialization: string };

type PreRegSlip = {
  preRegNo: string;
  patientName: string;
  hospitalCode: string;
  hospitalName: string;
  departmentName: string;
  doctorName?: string | null;
  preferredDate: string;
  slotStartTime: string | null;
  status: string;
  qrPayload: string;
};

function QrSvg({ value, size = 128 }: { value: string; size?: number }) {
  const cells = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
      const count = qr.modules.size;
      const rects: { x: number; y: number }[] = [];
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.modules.get(r, c)) rects.push({ x: c, y: r });
        }
      }
      return { count, rects };
    } catch {
      return { count: 21, rects: [] };
    }
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${cells.count + 2} ${cells.count + 2}`}
      aria-label={`QR Code for ${value}`}
      className="bg-white border border-[var(--s-line)] rounded-md p-1"
    >
      <rect width={cells.count + 2} height={cells.count + 2} fill="#FFFFFF" />
      {cells.rects.map((pt, i) => (
        <rect key={i} x={pt.x + 1} y={pt.y + 1} width={1} height={1} fill="#0F172A" />
      ))}
    </svg>
  );
}

const SLOTS = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "14:00", "14:30", "15:00", "16:00", "17:00"];

export function CitizenPreRegistrationView({
  hospitals,
  departments,
  doctors,
  todayIso,
}: {
  hospitals: HospitalOpt[];
  departments: DeptOpt[];
  doctors: DocOpt[];
  todayIso: string;
}) {
  const [mode, setMode] = useState<"register" | "lookup">("register");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slip, setSlip] = useState<PreRegSlip | null>(null);

  const defaultHospitalId = hospitals[0]?.id ?? "";
  const defaultDeptId = departments.find((d) => d.hospitalId === defaultHospitalId)?.id ?? "";

  const [form, setForm] = useState({
    hospitalId: defaultHospitalId,
    departmentId: defaultDeptId,
    doctorId: "",
    patientName: "",
    gender: "male",
    dob: "",
    phone: "",
    email: "",
    abhaNumber: "",
    preferredDate: todayIso,
    slotStartTime: "10:00",
    chiefComplaint: "",
  });

  const [lookup, setLookup] = useState({ preRegNo: "", phone: "" });

  const deptsForHosp = departments.filter((d) => d.hospitalId === form.hospitalId);
  const docsForDept = doctors.filter(
    (d) => d.primaryHospitalId === form.hospitalId && (!form.departmentId || d.departmentId === form.departmentId),
  );

  async function submitPreReg(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/public/hospital/preregistration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          doctorId: form.doctorId || null,
        }),
      });
      const json = (await res.json()) as { data?: PreRegSlip; error?: string };
      if (!res.ok || !json.data) {
        setError(json.error ?? "Could not submit pre-registration.");
        return;
      }
      setSlip(json.data);
    } catch {
      setError("Network error submitting pre-registration. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitLookup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ preRegNo: lookup.preRegNo.trim(), phone: lookup.phone.trim() });
      const res = await fetch(`/api/public/hospital/preregistration?${qs.toString()}`);
      const json = (await res.json()) as { data?: PreRegSlip; error?: string };
      if (!res.ok || !json.data) {
        setError(json.error ?? "No matching pre-registration slip found.");
        return;
      }
      setSlip(json.data);
    } catch {
      setError("Unable to look up slip right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="inline-flex self-start rounded-lg border border-[var(--s-line)] bg-[var(--s-soft)] p-1 gap-1">
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`px-4 py-2 rounded-md text-[14px] font-semibold transition ${
            mode === "register" ? "bg-white text-[var(--s-ink)] shadow-sm" : "text-[var(--s-ink-2)]"
          }`}
        >
          New OPD Pre-Registration
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("lookup");
            setError(null);
          }}
          className={`px-4 py-2 rounded-md text-[14px] font-semibold transition ${
            mode === "lookup" ? "bg-white text-[var(--s-ink)] shadow-sm" : "text-[var(--s-ink-2)]"
          }`}
        >
          Retrieve Existing Slip
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-800">
          {error}
        </div>
      )}

      {slip ? (
        <div className="rounded-xl border border-[var(--s-brand)]/30 bg-[var(--s-soft)] p-6 flex flex-col gap-4 print:border-black print:bg-white">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2 text-[var(--s-brand)] font-semibold text-[15px]">
              <CheckCircle2 size={20} /> OPD Pre-Registration Slip Ready
            </div>
            <div className="flex items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--s-brand)] text-white text-[13.5px] font-semibold"
              >
                <Printer size={15} /> Print Slip
              </button>
              <button
                type="button"
                onClick={() => setSlip(null)}
                className="inline-flex items-center h-9 px-3 rounded-lg border border-[var(--s-line)] bg-white text-[13.5px] font-semibold text-[var(--s-ink)]"
              >
                Book Another
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-6 items-center bg-white rounded-lg border border-[var(--s-line)] p-5">
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-[14px]">
              <div>
                <div className="text-[12px] text-[var(--s-ink-2)]">Pre-Registration No</div>
                <div className="font-mono font-bold text-[17px] text-[var(--s-ink)]">{slip.preRegNo}</div>
              </div>
              <div>
                <div className="text-[12px] text-[var(--s-ink-2)]">Status</div>
                <div className="font-semibold uppercase text-[var(--s-brand)]">{slip.status}</div>
              </div>
              <div>
                <div className="text-[12px] text-[var(--s-ink-2)]">Patient Name</div>
                <div className="font-semibold text-[var(--s-ink)]">{slip.patientName}</div>
              </div>
              <div>
                <div className="text-[12px] text-[var(--s-ink-2)]">Hospital</div>
                <div className="font-medium text-[var(--s-ink)]">{slip.hospitalName} ({slip.hospitalCode})</div>
              </div>
              <div>
                <div className="text-[12px] text-[var(--s-ink-2)]">OPD Department</div>
                <div className="font-medium text-[var(--s-ink)]">{slip.departmentName}</div>
              </div>
              <div>
                <div className="text-[12px] text-[var(--s-ink-2)]">Visit Date & Slot</div>
                <div className="font-medium text-[var(--s-ink)]">
                  {slip.preferredDate} {slip.slotStartTime ? `at ${slip.slotStartTime}` : "(Morning OPD)"}
                </div>
              </div>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <QrSvg value={slip.qrPayload} size={132} />
              <span className="text-[11px] font-mono text-[var(--s-ink-2)]">Present QR at OPD Counter</span>
            </div>
          </div>
        </div>
      ) : mode === "register" ? (
        <form onSubmit={submitPreReg} className="rounded-xl border border-[var(--s-line)] bg-white p-6 flex flex-col gap-5">
          {hospitals.length === 0 ? (
            <div className="text-[14px] text-[var(--s-ink-2)]">
              No active hospitals are currently accepting public online pre-registrations. Please sign in to the HMS Workspace to initialize your hospital campus first.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  Hospital *
                  <select
                    required
                    value={form.hospitalId}
                    onChange={(e) => {
                      const hid = e.target.value;
                      const firstDept = departments.find((d) => d.hospitalId === hid)?.id ?? "";
                      setForm({ ...form, hospitalId: hid, departmentId: firstDept, doctorId: "" });
                    }}
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal bg-white"
                  >
                    {hospitals.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.code}){h.city ? ` · ${h.city}` : ""}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  OPD Department *
                  <select
                    required
                    value={form.departmentId}
                    onChange={(e) => setForm({ ...form, departmentId: e.target.value, doctorId: "" })}
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal bg-white"
                  >
                    {deptsForHosp.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  Preferred Doctor (Optional)
                  <select
                    value={form.doctorId}
                    onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal bg-white"
                  >
                    <option value="">Any available department consultant</option>
                    {docsForDept.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        Dr {doc.fullName} ({doc.specialization})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                    Visit Date *
                    <input
                      type="date"
                      required
                      min={todayIso}
                      value={form.preferredDate}
                      onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                      className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                    Preferred Slot
                    <select
                      value={form.slotStartTime}
                      onChange={(e) => setForm({ ...form, slotStartTime: e.target.value })}
                      className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal bg-white"
                    >
                      {SLOTS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  Patient Full Name *
                  <input
                    required
                    value={form.patientName}
                    onChange={(e) => setForm({ ...form, patientName: e.target.value })}
                    placeholder="e.g. Rajesh Kumar Verma"
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  10-Digit Mobile Number *
                  <input
                    required
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="98XXXXXXXX"
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                    Gender *
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal bg-white"
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                    Date of Birth
                    <input
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                      className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  Email (Optional)
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="patient@example.com"
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  14-Digit ABHA Number (Optional)
                  <input
                    value={form.abhaNumber}
                    onChange={(e) => setForm({ ...form, abhaNumber: e.target.value })}
                    placeholder="91-XXXX-XXXX-XXXX"
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
                  Chief Complaint / Reason for Visit
                  <input
                    value={form.chiefComplaint}
                    onChange={(e) => setForm({ ...form, chiefComplaint: e.target.value })}
                    placeholder="Fever, follow-up, ortho consultation"
                    className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-normal"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-[var(--s-line)]">
                <span className="text-[13px] text-[var(--s-ink-2)]">
                  Show the generated Pre-Registration Slip QR at the hospital OPD registration desk for instant UHID & token issuance.
                </span>
                <button
                  type="submit"
                  disabled={busy || !form.hospitalId || !form.departmentId}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-[var(--s-brand)] text-white text-[15px] font-semibold disabled:opacity-60"
                >
                  <CalendarCheck2 size={18} />
                  {busy ? "Generating Slip..." : "Confirm OPD Pre-Registration"}
                </button>
              </div>
            </>
          )}
        </form>
      ) : (
        <form onSubmit={submitLookup} className="rounded-xl border border-[var(--s-line)] bg-white p-6 flex flex-col gap-4 max-w-[540px]">
          <div className="text-[14px] text-[var(--s-ink-2)]">
            Enter both your Pre-Registration Number and registered mobile number to retrieve your printable OPD QR slip.
          </div>
          <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
            Pre-Registration Number *
            <input
              required
              value={lookup.preRegNo}
              onChange={(e) => setLookup({ ...lookup, preRegNo: e.target.value })}
              placeholder="PREREG-2026-000001"
              className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13.5px] font-semibold text-[var(--s-ink)]">
            Registered Mobile Number *
            <input
              required
              type="tel"
              value={lookup.phone}
              onChange={(e) => setLookup({ ...lookup, phone: e.target.value })}
              placeholder="98XXXXXXXX"
              className="h-10 rounded-lg border border-[var(--s-line)] px-3 text-[14px]"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex self-start items-center gap-2 h-10 px-4 rounded-lg bg-[var(--s-brand)] text-white text-[14px] font-semibold disabled:opacity-60"
          >
            <Search size={16} /> {busy ? "Searching..." : "Retrieve OPD Slip"}
          </button>
        </form>
      )}
    </div>
  );
}
