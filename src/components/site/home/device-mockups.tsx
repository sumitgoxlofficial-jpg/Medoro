"use client";
import Image from "next/image";
import type { ReactNode } from "react";

export type ScreenSlide = {
  id: string;
  src: string;
  alt: string;
};

/**
 * Reusable Realistic Laptop Mockup Frame (Part 7 & Part 15):
 * Uses preloaded cross-fade slides to guarantee zero blank flicker during product switches.
 */
export function LaptopPresentation({
  title,
  badge,
  slides,
  activeId,
  sizes = "(min-width: 1024px) 620px, calc(100vw - 48px)",
  priority = false,
  overlay,
  screenNode,
  theme = "ivory",
}: {
  title: string;
  badge?: string;
  slides: ScreenSlide[];
  activeId: string;
  sizes?: string;
  priority?: boolean;
  overlay?: ReactNode;
  screenNode?: ReactNode;
  theme?: "ivory" | "dark";
}) {
  const bezelBg = theme === "dark" ? "bg-[#091813] border-white/20" : "bg-[#111827] border-[#CBD5E1]";
  const barBg = theme === "dark" ? "bg-[#0F241C] border-white/10 text-[#C3D3D0]" : "bg-[#1F2937] border-white/10 text-[#E5E7EB]";

  return (
    <div className="relative flex flex-col items-center">
      <div className={`relative w-full rounded-t-2xl border ${bezelBg} p-2 min-[640px]:p-2.5 shadow-[0_28px_70px_-28px_rgba(17,24,39,.45)] overflow-hidden`}>
        {/* Subtle glass screen reflection sheen */}
        <div aria-hidden className="pointer-events-none home-bezel-sheen absolute inset-0 z-10" />
        {/* Window bar */}
        <div className={`relative z-10 flex items-center gap-2 h-7 px-3 rounded-t-lg border-b ${barBg}`}>
          <span aria-hidden className="flex gap-1.5">
            <span className="size-2 rounded-full bg-white/30" />
            <span className="size-2 rounded-full bg-white/30" />
            <span className="size-2 rounded-full bg-white/30" />
          </span>
          <span className="text-[11px] font-medium truncate opacity-90">{title}</span>
          {badge ? (
            <span className="ml-auto rounded-full bg-[#10B981]/20 px-2 py-0.5 text-[10px] font-semibold text-[#6EE7B7]">
              {badge}
            </span>
          ) : null}
        </div>
        {/* 16:10 Screen Viewport */}
        <div className="relative aspect-[16/10] w-full bg-[#07120E] overflow-hidden rounded-b-lg">
          {screenNode ? (
            <div className="absolute inset-0">{screenNode}</div>
          ) : (
            slides.map((s) => (
              <Image
                key={s.id}
                src={s.src}
                alt={s.alt}
                width={1600}
                height={1000}
                priority={priority}
                loading={priority ? undefined : "eager"}
                sizes={sizes}
                className={`absolute inset-0 block w-full h-full object-cover object-top transition-opacity duration-300 ${
                  activeId === s.id ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
              />
            ))
          )}
          {overlay}
        </div>
      </div>
      {/* Slim Metallic Laptop Chassis Base Lip */}
      <div
        aria-hidden
        className="w-[104%] h-3 rounded-b-xl bg-gradient-to-b from-[#CBD5E1] to-[#94A3B8] shadow-[0_8px_18px_-8px_rgba(17,24,39,.4)] flex items-center justify-center"
      >
        <span className="w-16 h-1 rounded-full bg-[#64748B]/45" />
      </div>
    </div>
  );
}

/**
 * Coordinated Realistic Smartphone Mockup Frame (Part 7 & Part 15):
 * Pairs with LaptopPresentation so desktop & phone views update simultaneously on product selection.
 */
export function SmartphonePresentation({
  slides,
  activeId,
  priority = false,
  phoneNode,
  className = "",
}: {
  slides: ScreenSlide[];
  activeId: string;
  priority?: boolean;
  phoneNode?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`site-phone border border-[#123C2E]/25 bg-[#111827] ${className}`}>
      <div className="relative aspect-[9/19.2] w-full bg-white overflow-hidden">
        <span aria-hidden className="pointer-events-none home-bezel-sheen absolute inset-0 z-10" />
        {phoneNode ? (
          <div className="absolute inset-0">{phoneNode}</div>
        ) : (
          slides.map((s) => (
            <Image
              key={s.id}
              src={s.src}
              alt={s.alt}
              width={480}
              height={1040}
              priority={priority}
              loading={priority ? undefined : "eager"}
              sizes="140px"
              className={`absolute inset-0 block w-full h-full object-cover object-top transition-opacity duration-300 ${
                activeId === s.id ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            />
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Interactive 3D Pointer-Responsive Framing Wrapper (Part 8 & Part 15)
 */
export function Interactive3DPanel({
  children,
  className = "",
  dark = false,
}: {
  children: ReactNode;
  className?: string;
  dark?: boolean;
}) {
  return (
    <div className={`site-3d-card ${dark ? "site-dark" : ""} ${className}`}>
      {children}
    </div>
  );
}

export const DeviceMockup = LaptopPresentation;
