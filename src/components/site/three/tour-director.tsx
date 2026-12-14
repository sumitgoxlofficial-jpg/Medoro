"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play, RotateCcw, Sparkles, Unlock, Lock, Volume2, VolumeX } from "lucide-react";
import { useLang, useT } from "@/lib/i18n-client";
import { isVoiceSupported, speakNarration, stopNarration } from "./voice-narrator";

export interface GuidedStepLike {
  id: string;
  label: string;
  title: string;
  description: string;
}

const STEP_DURATION_MS = 6200;

/**
 * Shared coordinator powering:
 * - Desktop Sticky Scroll-Hold Workflow Cinema (page holds while scrolling steps cleanly through rooms)
 * - Auto-Play Guided Tour with smooth countdown progress
 * - Synchronized Browser Voice Narration (English / Hindi) that automatically paces steps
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

  // Stop speech cleanly when section scrolls out of view or component unmounts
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
      { threshold: 0.14 },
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

  // Auto-Play workflow timer when user is resting inside viewport
  useEffect(() => {
    if (!autoPlay || !inView || steps.length < 2) return;
    const interval = setInterval(() => {
      // Yield cleanly while actively scrolling or while Voice Guide is finishing the current explanation
      if (Date.now() - lastScrollAtRef.current < 1600) return;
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
          if (voiceEnabledRef.current) {
            speakCurrent(next.id, true);
          }
        }
      }
    }, 200);
    return () => clearInterval(interval);
  }, [autoPlay, inView, steps, speakCurrent]);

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
      setScrollDriven(false);
      setScrollProgress(null);
    }
  }, []);

  const toggleScrollHold = useCallback(() => {
    const next = !scrollDrivenRef.current;
    setScrollDriven(next);
    if (!next) {
      setScrollProgress(null);
    } else {
      setManualAutoPlay(false);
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
      setManualAutoPlay(true);
      setScrollDriven(false);
      setScrollProgress(null);
      elapsedRef.current = 0;
      setStepProgress(0);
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
 * Shared accessible control ribbon displaying Auto-Play toggle, Voice Guide button with EQ indicator,
 * Sticky Scroll-Hold Workflow switch, and step progress.
 */
export function TourDirectorBar({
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
}) {
  const t = useT();

  const surface = darkSection
    ? "bg-white/[.08] border-white/15 text-white"
    : "bg-white border-[var(--s-line)] text-[var(--s-ink)] shadow-sm";

  return (
    <div className={`rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 ${surface}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
            autoPlay
              ? "bg-[var(--s-brand)] text-white"
              : darkSection
                ? "bg-white/10 text-[#9FEBE0]"
                : "bg-[var(--s-brand-tint)] text-[var(--s-brand)]"
          }`}
        >
          <Sparkles size={13} aria-hidden />
          {t("Step")} {String(stepNumber).padStart(2, "0")} / {String(totalSteps).padStart(2, "0")}
        </span>
        <span className={`text-[13px] font-semibold truncate ${darkSection ? "text-white" : "text-[var(--s-ink)]"}`}>
          {t(stepLabel)}
        </span>
        <span className={`hidden min-[1024px]:inline text-[12px] ${darkSection ? "text-[#A7C0BC]" : "text-[var(--s-muted)]"}`}>
          {scrollDriven
            ? t("· Page holds as you scroll to move workflow")
            : autoPlay
              ? t("· Auto-playing product workflow")
              : t("· Paused on manual selection")}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {/* Voice Guide Button */}
        <button
          type="button"
          onClick={onToggleVoice}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold border cursor-pointer transition-all ${
            voiceEnabled
              ? "bg-[#0B5E5B] text-white border-[#0B5E5B] shadow-sm"
              : darkSection
                ? "bg-white/10 text-[#E2ECEA] border-white/20 hover:bg-white/15"
                : "bg-[#F2F9F8] text-[#0B5E5B] border-[#9FCFC9] hover:bg-[#E1F1EF]"
          }`}
        >
          {voiceEnabled ? <Volume2 size={14} aria-hidden /> : <VolumeX size={14} aria-hidden />}
          <span>{voiceEnabled ? (isSpeaking ? t("Voice explaining…") : t("Voice Guide On")) : t("Listen: Voice Tour")}</span>
          {isSpeaking ? (
            <span className="inline-flex items-end gap-[2px] h-3" aria-hidden>
              <span className="w-[2px] h-2 bg-[#5EEAD4] animate-pulse rounded-full" />
              <span className="w-[2px] h-3 bg-white animate-pulse rounded-full" />
              <span className="w-[2px] h-1.5 bg-[#5EEAD4] animate-pulse rounded-full" />
            </span>
          ) : null}
        </button>

        {/* Auto-Play Button */}
        <button
          type="button"
          onClick={onToggleAutoPlay}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold border cursor-pointer transition-colors ${
            autoPlay
              ? darkSection
                ? "bg-white/15 text-white border-white/25"
                : "bg-[#E6F4EC] text-[#1E7F4F] border-[#A7DFC0]"
              : darkSection
                ? "bg-white/5 text-[#C3D3D0] border-white/15 hover:bg-white/10"
                : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)]"
          }`}
        >
          {autoPlay ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
          <span>{autoPlay ? t("Pause Auto-Play") : t("Auto-Play Tour")}</span>
        </button>

        {/* Scroll-Hold Sync Toggle (Desktop) */}
        <button
          type="button"
          onClick={onToggleScrollHold}
          className={`hidden min-[1024px]:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold border cursor-pointer transition-colors ${
            scrollDriven
              ? darkSection
                ? "bg-[#134E4A] text-[#9FEBE0] border-[#2DD4BF]/40"
                : "bg-[#F2F9F8] text-[var(--s-brand)] border-[#B7DCD7]"
              : darkSection
                ? "bg-white/5 text-[#C3D3D0] border-white/15 hover:bg-white/10"
                : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)]"
          }`}
        >
          {scrollDriven ? <Unlock size={13} aria-hidden /> : <Lock size={13} aria-hidden />}
          <span>{scrollDriven ? t("Scroll-Hold On") : t("Sync Scroll-Hold")}</span>
        </button>

        {/* Restart */}
        <button
          type="button"
          onClick={onRestart}
          title={t("Restart tour")}
          aria-label={t("Restart tour")}
          className={`inline-flex items-center justify-center rounded-lg size-8 border cursor-pointer transition-colors ${
            darkSection
              ? "bg-white/5 text-[#C3D3D0] border-white/15 hover:bg-white/15"
              : "bg-white text-[var(--s-ink-2)] border-[var(--s-line)] hover:border-[var(--s-brand)]"
          }`}
        >
          <RotateCcw size={13} aria-hidden />
        </button>
      </div>

      {/* Live step timing bar */}
      <div className={`w-full h-1 rounded-full overflow-hidden ${darkSection ? "bg-white/10" : "bg-[#E6ECEA]"}`}>
        <div
          className="h-full bg-[var(--s-brand)] transition-all duration-200 ease-linear"
          style={{
            width: autoPlay
              ? `${Math.max(4, stepProgress)}%`
              : `${Math.round((stepNumber / Math.max(1, totalSteps)) * 100)}%`,
          }}
        />
      </div>
    </div>
  );
}
