"use client";

import { CheckCheck, Clock, FileText, Hospital, Pill, ScanLine, ShieldCheck, UserCheck } from "lucide-react";

/**
 * Authentic live-UI mockup screens rendered inside Laptop & Smartphone frames for products
 * whose live interface is conversational WhatsApp automation or e-Rx dispensary queue boards,
 * ensuring the mockup never displays an unrelated building photograph inside a laptop bezel.
 */

export function AutomationLiveDesktopScreen({ stepId = "auto-appt" }: { stepId?: string }) {
  const isMri = stepId === "auto-mri";
  return (
    <div className="w-full h-full bg-[#F1F5F4] text-[#111827] flex flex-col overflow-hidden text-[11px] select-none">
      {/* App Top Bar */}
      <div className="h-9 px-3.5 bg-[#0B2A20] text-white flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold">
          <span className="size-2 rounded-full bg-[#10B981]" />
          <span>Medoro City Hospital · WhatsApp Automation Desk</span>
        </div>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-[#D1FAE5]">Sample Interface</span>
      </div>

      {/* Split Workspace: Live WhatsApp Conversation + Connected HMS Slot Matrix */}
      <div className="flex-1 grid grid-cols-12 gap-2.5 p-2.5 min-h-0">
        {/* WhatsApp Chat Column */}
        <div className="col-span-6 rounded-xl border border-[#D4E2DC] bg-[#ECE5DD] flex flex-col overflow-hidden">
          <div className="px-3 py-2 bg-[#075E54] text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="size-6 rounded-full bg-[#10B981] flex items-center justify-center font-bold text-[10px] text-[#07120E]">
                MH
              </div>
              <div>
                <div className="font-semibold text-[11px] leading-tight">Medoro City Hospital</div>
                <div className="text-[9px] text-[#D1FAE5]">Verified Demo Flow</div>
              </div>
            </div>
            <ShieldCheck size={13} className="text-[#6EE7B7]" />
          </div>

          <div className="p-2.5 flex flex-col gap-2 text-[10px] flex-1">
            <div className="self-end rounded-lg bg-[#DCF8C6] px-2.5 py-1.5 max-w-[82%] shadow-2xs">
              <span>{isMri ? "Book MRI Brain scan tomorrow morning" : "Book Cardiology appointment"}</span>
              <span className="ml-1.5 inline-flex items-center text-[#0284C7]">
                <CheckCheck size={11} />
              </span>
            </div>

            <div className="self-start rounded-lg bg-white px-2.5 py-2 max-w-[92%] shadow-2xs border border-black/5">
              <div className="font-semibold text-[#123C2E]">
                {isMri ? "MRI Brain · Confirmed" : "Dr. Ananya Sharma · Cardiology"}
              </div>
              <div className="mt-1 text-[#4B5563]">
                {isMri
                  ? "Ref: RIS-MRI-104 · 09:30 AM · Diagnostic Block"
                  : "Queue Token: A-012 · Slot: 10:30 AM · OPD Desk"}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                <span className="rounded bg-[#D1FAE5] px-1.5 py-0.5 font-semibold text-[#123C2E]">Confirmed</span>
                <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[#374151]">Reminder Active</span>
              </div>
            </div>
          </div>
        </div>

        {/* Connected HMS Queue & Slot Panel */}
        <div className="col-span-6 rounded-xl border border-[#DCE8E3] bg-white p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-[#EEF2F0] pb-1.5">
            <span className="font-bold text-[#123C2E]">
              {isMri ? "Radiology Modalities · Live Slots" : "OPD Slot Allocation · Sync"}
            </span>
            <span className="text-[10px] text-[#10B981] font-semibold">Sample Data</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded-lg bg-[#F8FAF9] border border-[#E2ECE8] p-2">
              <div className="text-[9.5px] text-[#667085]">Token Status</div>
              <div className="text-[14px] font-bold text-[#111827] mt-0.5">{isMri ? "RIS-MRI-104" : "A-012"}</div>
            </div>
            <div className="rounded-lg bg-[#F8FAF9] border border-[#E2ECE8] p-2">
              <div className="text-[9.5px] text-[#667085]">Selected Slot</div>
              <div className="text-[14px] font-bold text-[#10B981] mt-0.5">{isMri ? "09:30 AM" : "10:30 AM"}</div>
            </div>
          </div>

          <div className="flex flex-col gap-1 mt-auto">
            {(isMri
              ? [
                  ["09:00 AM · CT Chest", "Reserved"],
                  ["09:30 AM · MRI Brain", "Current Booking"],
                  ["10:15 AM · Digital X-Ray", "Available"],
                ]
              : [
                  ["10:00 AM · Dr. Ananya Sharma", "Booked"],
                  ["10:30 AM · Dr. Ananya Sharma", "Current Booking"],
                  ["11:00 AM · Dr. Ananya Sharma", "Available"],
                ]
            ).map(([slot, state], idx) => (
              <div
                key={idx}
                className={`flex items-center justify-between rounded-md px-2 py-1 text-[10px] border ${
                  idx === 1 ? "border-[#10B981] bg-[#ECFDF5] font-semibold text-[#123C2E]" : "border-[#EEF2F0] bg-[#FAFBFB]"
                }`}
              >
                <span>{slot}</span>
                <span>{state}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PharmaFlowLiveDesktopScreen({ stepId = "pf-queue" }: { stepId?: string }) {
  const isPickup = stepId === "pf-pickup";
  return (
    <div className="w-full h-full bg-[#F8FAF9] text-[#111827] flex flex-col overflow-hidden text-[11px] select-none">
      <div className="h-9 px-3.5 bg-[#123C2E] text-white flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold">
          <Pill size={13} className="text-[#6EE7B7]" />
          <span>Medoro PharmaFlow · Hospital Dispensary Queue</span>
        </div>
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] text-[#D1FAE5]">e-Rx Sync</span>
      </div>

      <div className="flex-1 grid grid-cols-12 gap-2.5 p-2.5 min-h-0">
        {/* Incoming e-Rx Queue */}
        <div className="col-span-7 rounded-xl border border-[#DCE8E3] bg-white p-2.5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between pb-1 border-b border-[#EEF2F0]">
            <span className="font-bold text-[#123C2E]">Electronic Prescriptions</span>
            <span className="text-[9.5px] text-[#667085]">3 active tokens</span>
          </div>

          {[
            { id: "RX-A09", patient: "Rahul V. · Cardiology", stage: isPickup ? "Ready for Pickup" : "Pharmacist Verified", active: true },
            { id: "RX-A10", patient: "Meera N. · General Med", stage: "FEFO Picking", active: false },
            { id: "RX-A11", patient: "Arjun K. · Orthopaedics", stage: "Received from OPD", active: false },
          ].map((row) => (
            <div
              key={row.id}
              className={`rounded-lg border px-2.5 py-2 flex items-center justify-between ${
                row.active ? "border-[#10B981] bg-[#ECFDF5]" : "border-[#E5E7EB] bg-[#FAFAFA]"
              }`}
            >
              <div>
                <div className="font-bold text-[#111827]">{row.id} · {row.patient}</div>
                <div className="text-[9.5px] text-[#4B5563]">Amoxicillin 500mg + Pantoprazole 40mg</div>
              </div>
              <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${row.active ? "bg-[#10B981] text-[#07120E]" : "bg-[#E5E7EB] text-[#374151]"}`}>
                {row.stage}
              </span>
            </div>
          ))}
        </div>

        {/* Verification & Pickup Control */}
        <div className="col-span-5 rounded-xl border border-[#DCE8E3] bg-white p-2.5 flex flex-col justify-between">
          <div>
            <div className="font-bold text-[#123C2E] flex items-center gap-1.5">
              <ScanLine size={13} className="text-[#10B981]" />
              <span>{isPickup ? "Pickup Token P-09" : "Batch Verification"}</span>
            </div>
            <div className="mt-2 rounded-lg bg-[#0B2A20] text-white p-2.5">
              <div className="text-[9.5px] text-[#6EE7B7]">WhatsApp Collection Alert</div>
              <div className="font-bold text-[12px] mt-0.5">
                {isPickup ? "Medicines Ready at Counter 02" : "FEFO Batch B-2027 Verified"}
              </div>
              <div className="text-[9.5px] text-[#D1FAE5] mt-1">
                {isPickup ? "Immediate pickup selected" : "Expiry Aug 2027 · GST invoice linked"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[9.5px]">
            <div className="rounded-md bg-[#F3F4F6] p-1.5 flex items-center gap-1 font-medium">
              <UserCheck size={11} className="text-[#123C2E]" />
              <span>Verified</span>
            </div>
            <div className="rounded-md bg-[#ECFDF5] p-1.5 flex items-center gap-1 font-semibold text-[#123C2E]">
              <Clock size={11} />
              <span>02m Prep</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MobileScreenOverlay({ mode }: { mode: "hms" | "automation" | "pharmaflow" | "pharmacy" | "distribution" }) {
  if (mode === "automation") {
    return (
      <div className="w-full h-full bg-[#ECE5DD] text-[#111827] flex flex-col text-[7.5px] select-none">
        <div className="bg-[#075E54] text-white px-2 pt-3 pb-1.5 font-semibold flex items-center gap-1">
          <Hospital size={9} className="text-[#6EE7B7]" />
          <span className="truncate">Medoro Hospital</span>
        </div>
        <div className="p-1.5 flex flex-col gap-1">
          <div className="self-end bg-[#DCF8C6] rounded px-1.5 py-1 max-w-[85%]">Confirm 10:30 AM</div>
          <div className="bg-white rounded p-1.5 shadow-2xs border border-black/5">
            <div className="font-bold text-[#123C2E]">Booking Confirmed</div>
            <div className="text-[6.8px] text-[#4B5563]">Dr. Ananya Sharma</div>
            <div className="mt-0.5 rounded bg-[#D1FAE5] px-1 py-0.5 font-bold text-[#123C2E]">Queue: A-012</div>
          </div>
          <div className="bg-white rounded p-1.5 shadow-2xs border border-black/5 flex items-center gap-1">
            <FileText size={9} className="text-[#10B981]" />
            <span>Lab Report Ready</span>
          </div>
        </div>
      </div>
    );
  }
  if (mode === "pharmaflow") {
    return (
      <div className="w-full h-full bg-[#F8FAF9] text-[#111827] flex flex-col text-[7.5px] select-none">
        <div className="bg-[#123C2E] text-white px-2 pt-3 pb-1.5 font-semibold flex items-center gap-1">
          <Pill size={9} className="text-[#6EE7B7]" />
          <span>PharmaFlow</span>
        </div>
        <div className="p-1.5 flex flex-col gap-1.5">
          <div className="rounded bg-[#0B2A20] text-white p-1.5">
            <div className="text-[6.5px] text-[#6EE7B7]">Token Ready</div>
            <div className="font-bold text-[10px]">P-09</div>
          </div>
          <div className="rounded border border-[#DCE8E3] bg-white p-1">
            <div className="font-semibold">e-Rx Verified</div>
            <div className="text-[6.5px] text-[#667085]">Counter 02</div>
          </div>
        </div>
      </div>
    );
  }
  return null;
}
