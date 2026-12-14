"use client";

/**
 * Natural browser SpeechSynthesis narrator for interactive 3D product walkthroughs.
 * Uses only client-side OS/browser neural voices (zero remote audio requests, CSP `'self'` safe).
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

function pickBestVoice(lang: "en" | "hi"): SpeechSynthesisVoice | null {
  if (!isVoiceSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const preferredPatterns =
    lang === "hi"
      ? [/swara/i, /madhur/i, /google.*हिन्दी|google.*hindi/i, /^hi[-_]/i]
      : [
          /neerja|prabhat|heera|ravi/i,
          /microsoft.*(aria|jenny|guy|sonia).*natural/i,
          /google (uk|us) english/i,
          /natural/i,
          /^en[-_]in/i,
          /^en[-_](gb|us)/i,
          /^en/i,
        ];

  for (const pat of preferredPatterns) {
    const match = voices.find((v) => pat.test(v.name) || pat.test(v.lang));
    if (match) return match;
  }
  return voices[0] ?? null;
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

/**
 * Speaks a product workflow explanation aloud in English or Hindi.
 * Cancels prior speech cleanly so step transitions never overlap or queue up stale sentences.
 */
export function speakNarration(
  text: string,
  lang: "en" | "hi",
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
  },
) {
  stopNarration();
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean || !isVoiceSupported()) {
    callbacks?.onEnd?.();
    return;
  }

  try {
    const utter = new SpeechSynthesisUtterance(clean);
    const chosen = pickBestVoice(lang);
    if (chosen) utter.voice = chosen;
    utter.lang = lang === "hi" ? "hi-IN" : chosen?.lang || "en-IN";
    utter.rate = 0.98;
    utter.pitch = 1.0;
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

    // Fallback duration guard in case browser fails to fire `onend` after tab switches
    const wordCount = Math.max(6, clean.split(" ").length);
    const estMs = Math.min(18000, Math.max(4500, wordCount * 460 + 1800));
    safetyTimer = setTimeout(finish, estMs);

    window.speechSynthesis.speak(utter);
  } catch {
    callbacks?.onEnd?.();
  }
}
