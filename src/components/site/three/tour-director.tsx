"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Lock, Pause, Play, RotateCcw, Sparkles, Unlock, Volume2, VolumeX } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { isVoiceSupported, speakNarration, stopNarration, warmProductVoices } from "./voice-narrator";

export interface GuidedStepLike {
  id: string;
  label: string;
  title: string;
  description: string;
}

const STEP_DURATION_MS = 5500;

/**
 * Scroll-Driven Workflow & Optional Bottom Player Director:
 * - Default mode is **Scroll-Down Workflow**: scrolling down holds the showcase sticky in place
 *   and cleanly advances steps (`01` -> `N`) without timer autoplay fighting scroll.
 * - Clicking the bottom Play button enables hands-free looping Auto-Play (`01` -> `N` -> `01`).
 * - Clicking Play with Voice or Explain Aloud speaks each step aloud synchronously in Medoro's presenter voice.
 */
export function useGuidedTourDirector<T extends GuidedStepLike>(
  steps: T[],
  buildSpokenText: (step: T, idx: number, total: number, t: (s: string) => string) => string,
) {
  const t = useT();
  const lang = useLang();
  const wrapperRef = useRef<HTMLDivElement>(null);

  const [activeId, setActiveId] = useState<string>(steps[0]?.id ?? "");
  const [canPin, setCanPin] = useState(false);
  const [syncScroll, setScrollDriven] = useState(true);
  const scrollDriven = canPin && syncScroll;
  const [scrollProgress, setScrollProgress] = useState<number | null>(0);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [inView, setInView] = useState(false);
  const [stepProgress, setStepProgress] = useState(0);

  const activeIdRef = useRef(activeId);
  const scrollDrivenRef = useRef(scrollDriven);
  const autoPlayRef = useRef(autoPlay);
  const voiceEnabledRef = useRef(voiceEnabled);
  const inViewRef = useRef(inView);
  const isSpeakingRef = useRef(false);
  const elapsedRef = useRef(0);
  const lastNarratedIdRef = useRef<string | null>(null);

  useEffect(() => {
    warmProductVoices();
  }, []);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  useEffect(() => {
    scrollDrivenRef.current = scrollDriven;
  }, [scrollDriven]);
  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);
  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);
  useEffect(() => {
    inViewRef.current = inView;
  }, [inView]);

  const speakCurrent = useCallback(
    (stepId: string, force = false) => {
      if (!voiceEnabledRef.current && !force) return;
      const idx = Math.max(0, steps.findIndex((s) => s.id === stepId));
      const step = steps[idx];
      if (!step) return;
      if (!force && lastNarratedIdRef.current === step.id) return;
      lastNarratedIdRef.current = step.id;
      const script = buildSpokenText(step, idx, steps.length, t);
      isSpeakingRef.current = true;
      setIsSpeaking(true);
      speakNarration(script, lang, {
        onStart: () => {
          isSpeakingRef.current = true;
          setIsSpeaking(true);
        },
        onEnd: () => {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
        },
      });
    },
    [steps, buildSpokenText, t, lang],
  );

  // Stop speech cleanly when section scrolls out of view or unmounts
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = Boolean(entries[0]?.isIntersecting);
        setInView(visible);
        if (!visible) {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          stopNarration();
        }
      },
      { threshold: 0.08 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      stopNarration();
    };
  }, []);

  // Only pin when the complete tour, including its player controls, fits below the header.
  useEffect(() => {
    const panel = wrapperRef.current?.firstElementChild;
    if (!panel) return;
    const media = matchMedia("(min-width: 1040px) and (prefers-reduced-motion: no-preference)");
    const measure = () => setCanPin(media.matches && panel.clientHeight + 80 <= window.innerHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    measure();
    media.addEventListener("change", measure);
    window.addEventListener("resize", measure);
    return () => {
      media.removeEventListener("change", measure);
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, []);

  // Keep the selected control in view when switching away from a pinned step.
  useLayoutEffect(() => {
    const el = wrapperRef.current;
    if (el && !scrollDriven && scrollDrivenRef.current && inViewRef.current && el.getBoundingClientRect().top < 0) {
      window.scrollBy({ top: el.getBoundingClientRect().top - 72, behavior: "instant" });
    }
  }, [scrollDriven]);

  // Desktop Sticky Scroll-Hold Workflow progression: drives steps purely via scroll-down (never disabled by timers)
  useEffect(() => {
    if (!scrollDriven || steps.length < 2) return;
    const onScroll = () => {
      const el = wrapperRef.current;
      if (!el) return;

      const r = el.getBoundingClientRect();
      if (r.bottom < 80 || r.top > window.innerHeight * 0.85) return;

      const span = Math.max(1, el.offsetHeight - (el.firstElementChild?.clientHeight ?? window.innerHeight));
      const passed = Math.max(0, 72 - r.top);
      const rawP = Math.max(0, Math.min(1, passed / span));
      const segs = steps.length - 1;
      const scaled = rawP * segs;
      const base = Math.floor(scaled);
      const local = scaled - base;
      const smoothLocal = local < 0.22 ? 0 : local > 0.78 ? 1 : (local - 0.22) / 0.56;
      const p = Math.min(1, (base + smoothLocal) / segs);
      setScrollProgress(p);

      const idx = Math.min(segs, Math.max(0, Math.round(p * segs)));
      const nextStep = steps[idx];
      if (nextStep && nextStep.id !== activeIdRef.current) {
        elapsedRef.current = 0;
        setStepProgress(0);
        setActiveId(nextStep.id);
        if (voiceEnabledRef.current && inViewRef.current) {
          speakCurrent(nextStep.id);
        }
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [scrollDriven, steps, speakCurrent]);

  // Optional Play-Button looping timer (only active when user presses Play at the bottom)
  useEffect(() => {
    if (!autoPlay || !inView || steps.length < 2) return;
    const interval = setInterval(() => {
      if (voiceEnabledRef.current && isSpeakingRef.current) {
        setStepProgress((prev) => Math.min(92, prev + 3));
        return;
      }

      elapsedRef.current += 200;
      const pct = Math.min(100, Math.round((elapsedRef.current / STEP_DURATION_MS) * 100));
      setStepProgress(pct);

      if (elapsedRef.current >= STEP_DURATION_MS) {
        elapsedRef.current = 0;
        setStepProgress(0);
        const curIdx = Math.max(0, steps.findIndex((s) => s.id === activeIdRef.current));
        const next = steps[(curIdx + 1) % steps.length];
        if (next) {
          setActiveId(next.id);
          if (voiceEnabledRef.current && inViewRef.current) {
            speakCurrent(next.id, true);
          }
        }
      }
    }, 200);
    return () => clearInterval(interval);
  }, [autoPlay, inView, steps, speakCurrent]);

  const selectStep = useCallback(
    (id: string) => {
      setAutoPlay(false);
      elapsedRef.current = 0;
      setStepProgress(0);
      setScrollDriven(false);
      setScrollProgress(null);
      setActiveId(id);
      if (voiceEnabledRef.current) {
        speakCurrent(id, true);
      }
    },
    [speakCurrent],
  );

  const toggleAutoPlay = useCallback(() => {
    elapsedRef.current = 0;
    setStepProgress(0);
    const nextState = !autoPlayRef.current;
    setAutoPlay(nextState);
    if (nextState) {
      setScrollDriven(false);
      setScrollProgress(null);
      if (voiceEnabledRef.current) {
        speakCurrent(activeIdRef.current, true);
      }
    }
  }, [speakCurrent]);

  const toggleScrollHold = useCallback(() => {
    const next = !scrollDrivenRef.current;
    setScrollDriven(next);
    if (next) {
      setAutoPlay(false);
    } else {
      setScrollProgress(null);
    }
  }, []);

  const toggleVoiceGuide = useCallback(() => {
    if (!isVoiceSupported()) return;
    if (voiceEnabledRef.current) {
      voiceEnabledRef.current = false;
      setVoiceEnabled(false);
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      lastNarratedIdRef.current = null;
      stopNarration();
    } else {
      voiceEnabledRef.current = true;
      setVoiceEnabled(true);
      speakCurrent(activeIdRef.current, true);
    }
  }, [speakCurrent]);

  const replayCurrentVoice = useCallback(() => {
    voiceEnabledRef.current = true;
    setVoiceEnabled(true);
    speakCurrent(activeIdRef.current, true);
  }, [speakCurrent]);

  const restartTour = useCallback(() => {
    const first = steps[0]?.id;
    if (!first) return;
    elapsedRef.current = 0;
    setStepProgress(0);
    setScrollDriven(false);
    setScrollProgress(null);
    setAutoPlay(true);
    setActiveId(first);
    if (voiceEnabledRef.current) {
      speakCurrent(first, true);
    }
  }, [steps, speakCurrent]);

  const activeIdx = Math.max(0, steps.findIndex((s) => s.id === activeId));
  const activeStep = steps[activeIdx] ?? steps[0];

  return {
    wrapperRef,
    activeId,
    activeIdx,
    activeStep,
    autoPlay,
    scrollDriven,
    canPin,
    scrollProgress,
    voiceEnabled,
    isSpeaking,
    stepProgress,
    selectStep,
    toggleAutoPlay,
    toggleScrollHold,
    toggleVoiceGuide,
    replayCurrentVoice,
    restartTour,
  };
}

/**
 * Bottom Player Dock placed directly below the 3D scene:
 * Play/Pause button, Medoro Product Voice button, interactive step scrubber, and Scroll-Hold switch.
 */
export function TourBottomBar({
  stepNumber,
  totalSteps,
  stepLabel,
  autoPlay,
  scrollDriven,
  canPin,
  voiceEnabled,
  isSpeaking,
  stepProgress,
  darkSection = false,
  onToggleAutoPlay,
  onToggleScrollHold,
  onToggleVoice,
  onRestart,
  onJumpStep,
  steps,
}: {
  stepNumber: number;
  totalSteps: number;
  stepLabel: string;
  autoPlay: boolean;
  scrollDriven: boolean;
  canPin: boolean;
  voiceEnabled: boolean;
  isSpeaking: boolean;
  stepProgress: number;
  darkSection?: boolean;
  onToggleAutoPlay: () => void;
  onToggleScrollHold: () => void;
  onToggleVoice: () => void;
  onRestart: () => void;
  onJumpStep: (id: string) => void;
  steps: GuidedStepLike[];
}) {
  const t = useT();

  const surface = darkSection
    ? "bg-[#081F1D] border-white/15 text-white shadow-lg"
    : "bg-white border-[var(--s-line)] text-[var(--s-ink)] shadow-sm";

  return (
    <div className={`rounded-2xl border px-3.5 py-2.5 flex flex-col gap-2.5 ${surface}`}>
      {/* Clickable workflow timeline scrubber bar */}
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, totalSteps)}, minmax(0, 1fr))` }}>
        {steps.map((s, idx) => {
          const isCurrent = idx + 1 === stepNumber;
          const isDone = idx + 1 < stepNumber;
          const fill = isDone ? 100 : isCurrent ? (autoPlay ? Math.max(8, stepProgress) : 100) : 0;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onJumpStep(s.id)}
              title={t(s.label)}
              aria-label={`${t("Step")} ${idx + 1}: ${t(s.label)}`}
              className={`h-2 rounded-full overflow-hidden cursor-pointer transition-opacity hover:opacity-90 ${
                darkSection ? "bg-white/15" : "bg-[#E2ECE9]"
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-200 ease-linear ${
                  isCurrent ? "bg-[#0B5E5B]" : "bg-[#10B981]"
                }`}
                style={{ width: `${fill}%` }}
              />
            </button>
          );
        })}
      </div>

      {/* Prominent Bottom Play Button + Product Voice + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Primary Play / Pause Button */}
          <button
            type="button"
            onClick={onToggleAutoPlay}
            aria-label={autoPlay ? t("Pause tour") : t("Play tour")}
            className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-[13px] font-semibold cursor-pointer transition-all shadow-sm ${
              autoPlay
                ? "bg-[#0B5E5B] text-white hover:bg-[#084744]"
                : "bg-[#10B981] text-[#052E2B] hover:bg-[#34D399]"
            }`}
          >
            {autoPlay ? <Pause size={14} fill="currentColor" aria-hidden /> : <Play size={14} fill="currentColor" aria-hidden />}
            <span>{autoPlay ? t("Pause") : t("Play")}</span>
          </button>

          {/* Product Voice Presenter Toggle */}
          <button
            type="button"
            onClick={onToggleVoice}
            className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold border cursor-pointer transition-all ${
              voiceEnabled
                ? "bg-[#134E4A] text-white border-[#2DD4BF]"
                : darkSection
                  ? "bg-white/10 text-[#E2ECEA] border-white/20 hover:bg-white/15"
                  : "bg-[#F2F9F8] text-[#0B5E5B] border-[#9FCFC9] hover:bg-[#E1F1EF]"
            }`}
          >
            {voiceEnabled ? <Volume2 size={15} aria-hidden /> : <VolumeX size={15} aria-hidden />}
            <span>{voiceEnabled ? (isSpeaking ? t("Voice explaining…") : t("Product Voice On")) : t("Play with Voice")}</span>
            {isSpeaking ? (
              <span className="inline-flex items-end gap-[2px] h-3" aria-hidden>
                <span className="w-[2px] h-2 bg-[#5EEAD4] animate-pulse rounded-full" />
                <span className="w-[2px] h-3 bg-white animate-pulse rounded-full" />
                <span className="w-[2px] h-1.5 bg-[#5EEAD4] animate-pulse rounded-full" />
              </span>
            ) : null}
          </button>

          <div className="flex items-center gap-1.5 min-w-0 pl-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${
                darkSection ? "bg-white/10 text-[#9FEBE0]" : "bg-[var(--s-brand-tint)] text-[var(--s-brand)]"
              }`}
            >
              <Sparkles size={11} aria-hidden />
              {String(stepNumber).padStart(2, "0")}/{String(totalSteps).padStart(2, "0")}
            </span>
            <span className={`text-[13px] font-medium truncate max-w-[260px] ${darkSection ? "text-[#DCE8E6]" : "text-[var(--s-ink-2)]"}`}>
              {t(stepLabel)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            hidden={!canPin}
            onClick={onToggleScrollHold}
            className={`inline-flex items-center gap-1.5 rounded-full h-8 px-3 text-[12px] font-semibold border cursor-pointer transition-colors ${
              scrollDriven
                ? darkSection
                  ? "bg-[#134E4A] text-[#9FEBE0] border-[#2DD4BF]/40"
                  : "bg-[#F2F9F8] text-[var(--s-brand)] border-[#B7DCD7]"
                : darkSection
                  ? "bg-white/5 text-[#C3D3D0] border-white/15 hover:bg-white/10"
                  : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)]"
            }`}
          >
            {scrollDriven ? <Unlock size={12} aria-hidden /> : <Lock size={12} aria-hidden />}
            <span>{scrollDriven ? t("Scroll-Hold On") : t("Sync Scroll-Hold")}</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            title={t("Restart tour")}
            aria-label={t("Restart tour")}
            className={`inline-flex items-center justify-center rounded-full size-8 border cursor-pointer transition-colors ${
              darkSection
                ? "bg-white/5 text-[#C3D3D0] border-white/15 hover:bg-white/15"
                : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)]"
            }`}
          >
            <RotateCcw size={13} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
