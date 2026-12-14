"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Lock, Pause, Play, RotateCcw, Sparkles, Unlock, Volume2, VolumeX } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { isVoiceSupported, speakNarration, stopNarration, unlockProductVoice } from "./voice-narrator";

export interface GuidedStepLike {
  id: string;
  label: string;
  title: string;
  description: string;
}

const STEP_DURATION_MS = 5200;

/**
 * Shared coordinator powering 100% automatic non-stop workflow tours:
 * - Continuous Auto-Play loop (`01` → `N` → `01`) that never silently stops after scroll or step selection
 * - Desktop Sticky Scroll-Hold Workflow Cinema
 * - Synchronized Medoro Video Presenter Voice narration
 */
export function useGuidedTourDirector<T extends GuidedStepLike>(
  steps: T[],
  buildSpokenText: (step: T, idx: number, total: number, t: (s: string) => string) => string,
) {
  const t = useT();
  const lang = useLang();
  const wrapperRef = useRef<HTMLDivElement>(null);

  const prefersReduced = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );

  const [activeId, setActiveId] = useState<string>(steps[0]?.id ?? "");
  const [scrollDriven, setScrollDriven] = useState<boolean>(true);
  const [scrollProgress, setScrollProgress] = useState<number | null>(0);
  const [manualAutoPlay, setManualAutoPlay] = useState<boolean | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [inView, setInView] = useState(false);
  const [stepProgress, setStepProgress] = useState(0);

  // Full automation: active continuously unless user explicitly pauses or OS enforces reduced-motion
  const autoPlay = manualAutoPlay ?? !prefersReduced;

  const activeIdRef = useRef(activeId);
  const scrollDrivenRef = useRef(scrollDriven);
  const autoPlayRef = useRef(autoPlay);
  const voiceEnabledRef = useRef(voiceEnabled);
  const inViewRef = useRef(inView);
  const lastScrollAtRef = useRef(0);
  const isSpeakingRef = useRef(false);
  const elapsedRef = useRef(0);
  const lastNarratedIdRef = useRef<string | null>(null);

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
      void speakNarration(script, lang, {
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

  // Track viewport visibility so voice shuts off cleanly when user scrolls away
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

  // Desktop Sticky Scroll-Hold Workflow progression
  useEffect(() => {
    if (!scrollDriven || steps.length < 2) return;
    const onScroll = () => {
      const el = wrapperRef.current;
      if (!el) return;
      if (window.innerWidth < 1024) return;
      const r = el.getBoundingClientRect();
      if (r.bottom < 80 || r.top > window.innerHeight * 0.85) return;

      lastScrollAtRef.current = Date.now();
      const span = Math.max(1, el.offsetHeight - window.innerHeight * 0.78);
      const passed = Math.max(0, 76 - r.top);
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
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [scrollDriven, steps, speakCurrent]);

  // Continuous non-stop Auto-Play workflow timer (`01` -> `N` -> `01`) whenever active
  useEffect(() => {
    if (!autoPlay || steps.length < 2) return;
    const interval = setInterval(() => {
      // Yield only for 1.1s while scroll wheel is actively moving
      if (Date.now() - lastScrollAtRef.current < 1100) return;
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
        setScrollDriven(false);
        setScrollProgress(null);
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
  }, [autoPlay, steps, speakCurrent]);

  // Selecting a step focuses it and keeps Auto-Play rolling forward automatically
  const selectStep = useCallback(
    (id: string) => {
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
    setManualAutoPlay(nextState);
    if (nextState) {
      unlockProductVoice();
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
    if (!next) {
      setScrollProgress(null);
    }
  }, []);

  const toggleVoiceGuide = useCallback(() => {
    if (!isVoiceSupported()) return;
    unlockProductVoice();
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
      setManualAutoPlay(true);
      setScrollDriven(false);
      setScrollProgress(null);
      elapsedRef.current = 0;
      setStepProgress(0);
      speakCurrent(activeIdRef.current, true);
    }
  }, [speakCurrent]);

  const replayCurrentVoice = useCallback(() => {
    unlockProductVoice();
    voiceEnabledRef.current = true;
    setVoiceEnabled(true);
    speakCurrent(activeIdRef.current, true);
  }, [speakCurrent]);

  const restartTour = useCallback(() => {
    const first = steps[0]?.id;
    if (!first) return;
    unlockProductVoice();
    elapsedRef.current = 0;
    setStepProgress(0);
    setScrollDriven(false);
    setScrollProgress(null);
    setManualAutoPlay(true);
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
 * Clean Bottom Player Dock placed directly below the 3D scene:
 * Prominent Play/Pause button, Medoro Product Voice button, interactive step scrubber, and Scroll-Hold switch.
 */
export function TourBottomBar({
  stepNumber,
  totalSteps,
  stepLabel,
  autoPlay,
  scrollDriven,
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
            onClick={onToggleScrollHold}
            className={`hidden min-[1024px]:inline-flex items-center gap-1.5 rounded-full h-8 px-3 text-[12px] font-semibold border cursor-pointer transition-colors ${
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
