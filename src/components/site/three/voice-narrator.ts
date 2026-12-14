"use client";

/**
 * Synchronous-safe SpeechSynthesis narrator tuned to Medoro's Indian female product-video presenter voice
 * (Microsoft Heera / Neerja / Swara / Google Indian English & Hindi).
 * Avoids awaiting inside click events and avoids Chrome's cancel()+speak() silent-drop race condition.
 */

let safetyTimer: ReturnType<typeof setTimeout> | null = null;
let cancelDelayTimer: ReturnType<typeof setTimeout> | null = null;
let keepAliveTimer: ReturnType<typeof setInterval> | null = null;
let voicesInitialized = false;

function clearTimers() {
  if (safetyTimer !== null) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  if (cancelDelayTimer !== null) {
    clearTimeout(cancelDelayTimer);
    cancelDelayTimer = null;
  }
  if (keepAliveTimer !== null) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

export function isVoiceSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

/** Pre-warms browser voices so click handlers can speak synchronously without losing user activation. */
export function warmProductVoices() {
  if (!isVoiceSupported() || voicesInitialized) return;
  voicesInitialized = true;
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", () => {
      window.speechSynthesis.getVoices();
    });
  } catch {
    // Ignore restricted environments
  }
}

function pickVideoPresenterVoice(lang: "en" | "hi"): SpeechSynthesisVoice | null {
  if (!isVoiceSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const female = /female|neerja|swara|aditi|priya|veena|kalpana|lekha|heera|aria|jenny|zira|kore|aoede|google/i;
  if (lang === "hi") {
    const hiVoices = voices.filter((v) => /^hi([-_]|$)/i.test(v.lang));
    return (
      hiVoices.find((v) => female.test(v.name)) ??
      hiVoices[0] ??
      voices.find((v) => female.test(v.name)) ??
      voices[0] ??
      null
    );
  }

  const enIn = voices.filter((v) => /^en[-_]IN/i.test(v.lang));
  const enAll = voices.filter((v) => /^en/i.test(v.lang));
  return (
    enIn.find((v) => female.test(v.name)) ??
    enIn[0] ??
    enAll.find((v) => female.test(v.name)) ??
    enAll[0] ??
    voices[0] ??
    null
  );
}

export function stopNarration() {
  clearTimers();
  if (isVoiceSupported()) {
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore cancel quirks
    }
  }
}

/**
 * Speaks workflow explanation synchronously on click or step change.
 * Works around Chromium's `cancel() + speak()` silence bug and Chrome's ~15s speech pause quirk.
 */
export function speakNarration(
  text: string,
  lang: "en" | "hi",
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
  },
) {
  warmProductVoices();
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || !isVoiceSupported()) {
    callbacks?.onEnd?.();
    return;
  }

  clearTimers();

  const launchSpeech = () => {
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }

      const utter = new SpeechSynthesisUtterance(clean);
      const chosen = pickVideoPresenterVoice(lang);
      if (chosen) utter.voice = chosen;
      utter.lang = lang === "hi" ? "hi-IN" : chosen?.lang || "en-IN";
      utter.rate = 0.98;
      utter.pitch = 1.06;
      utter.volume = 1.0;

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimers();
        callbacks?.onEnd?.();
      };

      utter.onstart = () => callbacks?.onStart?.();
      utter.onend = finish;
      utter.onerror = finish;

      // Keep Chrome speech engine active on longer sentences
      keepAliveTimer = setInterval(() => {
        try {
          if (window.speechSynthesis.paused) window.speechSynthesis.resume();
        } catch {
          // Ignore keepalive errors
        }
      }, 3000);

      const wordCount = Math.max(6, clean.split(" ").length);
      const estMs = Math.min(18000, Math.max(4500, wordCount * 460 + 1800));
      safetyTimer = setTimeout(finish, estMs);

      window.speechSynthesis.speak(utter);
    } catch {
      callbacks?.onEnd?.();
    }
  };

  try {
    const busy = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    if (busy) {
      window.speechSynthesis.cancel();
      cancelDelayTimer = setTimeout(launchSpeech, 60);
    } else {
      launchSpeech();
    }
  } catch {
    launchSpeech();
  }
}
