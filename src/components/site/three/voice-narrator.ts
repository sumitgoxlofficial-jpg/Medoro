"use client";

/**
 * Natural Indian-English & Hindi SpeechSynthesis narrator aligned with Medoro's product video presenter voice
 * (female Indian Neural / Chirp3-HD profile: Neerja, Swara, Aditi, Lekha, Kore).
 * Zero external requests (CSP `'self'` safe) with async voice loading & mobile gesture unlock.
 */

let safetyTimer: ReturnType<typeof setTimeout> | null = null;

function clearSafetyTimer() {
  if (safetyTimer !== null) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
}

export function isVoiceSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

/** Unlocks speech synthesis on iOS/Chrome inside a direct Play or Voice tap. */
export function unlockProductVoice() {
  if (!isVoiceSupported()) return;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch {
    // Ignore restricted autoplay contexts
  }
}

function voicesReady(ms = 1200): Promise<void> {
  if (!isVoiceSupported() || window.speechSynthesis.getVoices().length > 0) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", done);
      resolve();
    };
    window.speechSynthesis.addEventListener?.("voiceschanged", done);
    setTimeout(done, ms);
  });
}

/** Matches Medoro's product video presenter profile (female Indian English / Hindi neural voice). */
function pickVideoPresenterVoice(lang: "en" | "hi"): SpeechSynthesisVoice | null {
  if (!isVoiceSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const female = /female|neerja|swara|aditi|priya|veena|kalpana|lekha|heera|aria|jenny|zira|kore|aoede|google/i;
  if (lang === "hi") {
    const hiVoices = voices.filter((v) => /^hi([-_]|$)/i.test(v.lang));
    return hiVoices.find((v) => female.test(v.name)) ?? hiVoices[0] ?? voices.find((v) => female.test(v.name)) ?? voices[0] ?? null;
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
  clearSafetyTimer();
  if (isVoiceSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser quirks when canceling inactive speech queues
    }
  }
}

let speakToken = 0;

/**
 * Speaks a product workflow explanation aloud using Medoro's product-video presenter voice profile.
 * Waits briefly for OS voices to populate (`voiceschanged`) so Chrome/Edge select the Indian presenter voice cleanly.
 */
export async function speakNarration(
  text: string,
  lang: "en" | "hi",
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
  },
) {
  const token = ++speakToken;
  stopNarration();
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || !isVoiceSupported()) {
    callbacks?.onEnd?.();
    return;
  }

  await voicesReady();
  if (token !== speakToken) return;

  try {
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
      clearSafetyTimer();
      callbacks?.onEnd?.();
    };

    utter.onstart = () => callbacks?.onStart?.();
    utter.onend = finish;
    utter.onerror = finish;

    const wordCount = Math.max(6, clean.split(" ").length);
    const estMs = Math.min(18000, Math.max(4500, wordCount * 460 + 1800));
    safetyTimer = setTimeout(finish, estMs);

    window.speechSynthesis.speak(utter);
  } catch {
    callbacks?.onEnd?.();
  }
}
