"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { MedoroProductId } from "./ui-canvas-textures";

export type DeviceCameraAngle = "perspective" | "front" | "zoom";

function AutomationDesktopFrame() {
  return (
    <div className="w-full h-full bg-[#F8F7F4] text-[#171A1D] flex flex-col overflow-hidden text-left select-none">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#172A3A] text-white text-[10px]">
        <span className="font-semibold">Medoro Hospital Automation · Patient Intake</span>
        <span className="text-[#C9DDD7] font-medium">Sample UI · En/Hi</span>
      </div>
      <div className="grid grid-cols-12 gap-2.5 p-2.5 flex-1 min-h-0">
        <div className="col-span-5 rounded-lg bg-[#ECE5DD] border border-[#C7CDD1] flex flex-col overflow-hidden">
          <div className="px-2.5 py-1.5 bg-[#075E54] text-white text-[9.5px] font-semibold">
            City Care Hospital · Verified
          </div>
          <div className="p-2 flex flex-col gap-1.5 text-[9px] leading-tight">
            <div className="self-end bg-[#DCF8C6] text-[#171A1D] px-2 py-1.5 rounded-md shadow-xs max-w-[90%]">
              Book Cardiology OPD · Tomorrow 10:30 AM
            </div>
            <div className="self-start bg-white text-[#171A1D] px-2 py-1.5 rounded-md shadow-xs max-w-[92%]">
              <strong>Token A-012 Confirmed</strong>
              <br />Dr. Ananya · Room 204
            </div>
            <div className="self-start bg-white text-[#171A1D] px-2 py-1 rounded-md shadow-xs max-w-[92%]">
              Live Queue: #A-009 serving (ETA 14m)
            </div>
          </div>
        </div>
        <div className="col-span-7 flex flex-col gap-2">
          <div className="rounded-lg bg-white border border-[#E2E4E1] p-2.5 flex-1 flex flex-col justify-between">
            <div className="flex items-center justify-between border-b border-[#E2E4E1] pb-1.5">
              <span className="text-[10.5px] font-bold text-[#171A1D]">Slot Allocation · Cardiology</span>
              <span className="px-2 py-0.5 rounded-full bg-[#C9DDD7]/60 text-[#116653] text-[9px] font-semibold">Synced</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 py-1.5 text-center">
              {[
                ["10:30 AM", "A-012"],
                ["10:45 AM", "A-013"],
                ["11:00 AM", "Open"],
              ].map(([tm, tok]) => (
                <div key={tm} className="rounded-md bg-[#F0F0EC] border border-[#E2E4E1] py-1.5 px-1">
                  <div className="text-[9px] text-[#64748B]">{tm}</div>
                  <div className="text-[10px] font-bold text-[#171A1D]">{tok}</div>
                </div>
              ))}
            </div>
            <div className="rounded-md bg-[#F8F7F4] border border-[#E2E4E1] px-2.5 py-1.5 text-[9.5px] text-[#171A1D] flex justify-between">
              <span>Report Link Delivered</span>
              <span className="font-semibold text-[#16836B]">CBC + ECG PDF</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PharmaFlowDesktopFrame() {
  return (
    <div className="w-full h-full bg-[#FFFFFF] text-[#171A1D] flex flex-col overflow-hidden text-left select-none">
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#172A3A] text-white text-[10px]">
        <span className="font-semibold">Medoro PharmaFlow · Central Hospital Dispensary</span>
        <span className="text-[#C9DDD7] font-medium">Token Queue</span>
      </div>
      <div className="p-2.5 grid grid-cols-3 gap-2 flex-1 min-h-0 bg-[#F8F7F4]">
        <div className="rounded-lg bg-white border border-[#E2E4E1] p-2 flex flex-col gap-1.5">
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#64748B]">1. Incoming e-Rx</div>
          <div className="rounded-md bg-[#F8F7F4] border border-[#E2E4E1] p-2 text-[9px]">
            <div className="font-bold text-[#171A1D]">RX-4029 · Ward 3B</div>
            <div className="text-[#64748B]">3 items · Immediate pickup</div>
          </div>
          <div className="rounded-md bg-[#F8F7F4] border border-[#E2E4E1] p-2 text-[9px]">
            <div className="font-bold text-[#171A1D]">RX-4030 · OPD 02</div>
            <div className="text-[#64748B]">2 items · Verified doctor e-Rx</div>
          </div>
        </div>
        <div className="rounded-lg bg-white border border-[#16836B]/45 p-2 flex flex-col gap-1.5">
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#16836B]">2. Verification</div>
          <div className="rounded-md bg-[#C9DDD7]/30 border border-[#16836B]/30 p-2 text-[9px]">
            <div className="font-bold text-[#171A1D]">Token P-09 Packing</div>
            <div className="text-[#116653]">Batch FEFO check passed</div>
          </div>
          <div className="mt-auto rounded-md bg-[#16836B] text-white text-center py-1 text-[9px] font-semibold">
            Mark Counter 02 Ready
          </div>
        </div>
        <div className="rounded-lg bg-white border border-[#E2E4E1] p-2 flex flex-col gap-1.5">
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#64748B]">3. Counter Dispatch</div>
          <div className="rounded-md bg-[#171A1D] text-white p-2 text-center">
            <div className="text-[8.5px] text-[#C9DDD7]">SERVING AT COUNTER 02</div>
            <div className="text-[16px] font-bold leading-tight">P-09</div>
          </div>
          <div className="text-[8.5px] text-[#64748B]">WhatsApp collection alert dispatched</div>
        </div>
      </div>
    </div>
  );
}

function MobileFrameContent({ productId }: { productId: MedoroProductId }) {
  if (productId === "pharmacy" || productId === "hms") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- local verified app screenshot
      <img
        src="/site/mobile-dashboard.webp"
        alt="Medoro mobile counter interface"
        className="w-full h-full object-cover object-top"
      />
    );
  }
  if (productId === "distribution") {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- local verified distribution mobile screenshot
      <img
        src="/site/dist-mobile-dashboard.webp"
        alt="Medoro distribution mobile salesman interface"
        className="w-full h-full object-cover object-top"
      />
    );
  }
  if (productId === "pharmaflow") {
    return (
      <div className="w-full h-full bg-[#F8F7F4] p-2.5 flex flex-col justify-between text-[#171A1D] text-left">
        <div>
          <div className="text-[9px] font-bold uppercase tracking-wider text-[#16836B]">PharmaFlow Queue</div>
          <div className="mt-1.5 rounded-lg bg-[#171A1D] text-white p-2.5 text-center">
            <div className="text-[8px] text-[#C9DDD7]">READY COUNTER 02</div>
            <div className="text-[20px] font-bold">P-09</div>
          </div>
        </div>
        <div className="rounded-lg bg-white border border-[#E2E4E1] p-2 text-[8.5px] leading-snug">
          <div className="font-semibold">3 Medicines Packed</div>
          <div className="text-[#64748B]">Pickup slot 11:15 AM</div>
        </div>
      </div>
    );
  }
  return (
    <div className="w-full h-full bg-[#ECE5DD] flex flex-col text-left">
      <div className="bg-[#075E54] text-white px-2.5 py-2 text-[9px] font-semibold">Medoro Care</div>
      <div className="p-2 flex flex-col gap-1.5 text-[8.5px] leading-snug">
        <div className="self-end bg-[#DCF8C6] text-[#171A1D] px-2 py-1 rounded">OPD Token?</div>
        <div className="self-start bg-white text-[#171A1D] px-2 py-1.5 rounded shadow-xs">
          <strong>Token A-012</strong>
          <br />Room 204 · Est 14m
        </div>
      </div>
    </div>
  );
}

/**
 * Coordinated Brushed-Aluminium Laptop + Smartphone Hardware Showcase:
 * Transitions outgoing & incoming Desktop and Mobile software screens together cleanly via Framer Motion.
 */
export function RealisticDeviceShowcase({
  productId,
  lang,
  angle = "perspective",
  compact = false,
  focusCoord,
}: {
  productId: MedoroProductId;
  lang: "en" | "hi";
  angle?: DeviceCameraAngle;
  compact?: boolean;
  focusCoord?: { x: number; y: number } | null;
}) {
  const desktopImg =
    productId === "hms"
      ? "/hms/live-demo-overview.webp"
      : productId === "pharmacy"
        ? lang === "hi"
          ? "/site/dashboard-hi.webp"
          : "/site/dashboard.webp"
        : productId === "distribution"
          ? lang === "hi"
            ? "/site/dist-dashboard-hi.webp"
            : "/site/dist-dashboard.webp"
          : null;

  const altText =
    productId === "hms"
      ? "Medoro HMS hospital dashboard"
      : productId === "pharmacy"
        ? "Medoro Pharmacy software dashboard"
        : "Medoro Distribution warehouse & GST billing dashboard";

  return (
    <div
      data-testid="product-devices"
      className={`home-device-stage relative flex items-end justify-center gap-3 ${
        compact ? "py-1" : "py-4 sm:py-6"
      }`}
    >
      {/* Brushed Aluminium Laptop */}
      <div
        data-angle={angle}
        className={`home-device-tilt relative w-full ${compact ? "max-w-[500px]" : "max-w-[700px]"}`}
      >
        <div className="rounded-t-[16px] bg-[#1D2228] p-[7px] sm:p-[9px] border border-[#3B424C] shadow-[0_24px_60px_-22px_rgba(23,26,29,0.45)] relative">
          <div className="pointer-events-none home-bezel-sheen absolute inset-0 rounded-t-[16px]" />
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[9px] bg-white border border-black/15">
            <AnimatePresence mode="wait">
              <motion.div
                key={`desk-${productId}-${lang}`}
                initial={{ opacity: 0, scale: 0.985, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.99, y: -6 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="w-full h-full"
              >
                {desktopImg ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local high-resolution authentic screenshot
                  <img src={desktopImg} alt={altText} className="w-full h-full object-cover object-top" />
                ) : productId === "automation" ? (
                  <AutomationDesktopFrame />
                ) : (
                  <PharmaFlowDesktopFrame />
                )}
              </motion.div>
            </AnimatePresence>

            {/* Optional Pulsing Focus Beacon on Desktop Screen */}
            {focusCoord && (
              <motion.div
                aria-hidden
                animate={{ left: `${focusCoord.x}%`, top: `${focusCoord.y}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20"
              >
                <span className="home-locator-ring absolute -inset-2.5 rounded-full border-2 border-[#16836B]" />
                <span className="relative block size-3.5 rounded-full bg-[#16836B] ring-2 ring-white shadow-md" />
              </motion.div>
            )}
          </div>
        </div>
        {/* Laptop Deck Base */}
        <div className="relative mx-auto h-3 w-[104%] -ml-[2%] rounded-b-xl bg-gradient-to-b from-[#D2D6DC] via-[#BFC5CC] to-[#98A0AA] border-t border-white/60 shadow-md">
          <div className="mx-auto h-1 w-16 rounded-b-full bg-[#7A838E]" />
        </div>
      </div>

      {/* Coordinated Smartphone Hardware beside Laptop */}
      <div
        className={`hidden sm:block flex-none ${
          compact ? "w-[116px]" : "w-[144px]"
        } -ml-10 -mb-1 z-10 rounded-[22px] bg-[#1D2228] p-[5px] border border-[#454D58] shadow-[0_22px_45px_-18px_rgba(23,26,29,0.55)]`}
      >
        <div className="aspect-[9/19] w-full overflow-hidden rounded-[17px] bg-white relative">
          <AnimatePresence mode="wait">
            <motion.div
              key={`mob-${productId}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="w-full h-full"
            >
              <MobileFrameContent productId={productId} />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
