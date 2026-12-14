// Browser speech recognition (Web Speech API) shared by the chat and the voice page.

import type { T } from "./i18n";

// Not in TypeScript's DOM lib, so type just what we use.
export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((e: {
        resultIndex: number;
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechCtor = new () => SpeechRecognitionLike;

export function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Joins the pieces a recognizer hands back. Some phones (Android Chrome) send each piece again
 * with more words on it, "বাজারে" then "বাজারে ৫০০ টাকা"; such a piece replaces the one before
 * instead of repeating it, and a piece already at the end is not added twice.
 */
export function joinHeard(pieces: string[]): string {
  let text = "";
  for (const raw of pieces) {
    const piece = raw.replace(/\s+/g, " ").trim();
    if (!piece) continue;
    if (!text || piece.startsWith(text)) text = piece;
    else if (!text.endsWith(piece)) text = `${text} ${piece}`;
  }
  return text;
}

export const noopSubscribe = () => () => {};

export const voiceErrors = (t: T): Record<string, string> => ({
  "not-allowed": t("মাইক্রোফোনের অনুমতি দিন (ব্রাউজারের অ্যাড্রেস বারে)।", "Allow the microphone (in the browser's address bar)."),
  "service-not-allowed": t("মাইক্রোফোনের অনুমতি দিন (ব্রাউজারের অ্যাড্রেস বারে)।", "Allow the microphone (in the browser's address bar)."),
  "no-speech": t("কিছু শুনতে পাইনি। আবার বলুন।", "I didn't hear anything. Please say it again."),
  "audio-capture": t("মাইক্রোফোন পাওয়া যায়নি।", "No microphone found."),
  network: t("ভয়েসের জন্য ইন্টারনেট সংযোগ লাগবে।", "Voice needs an internet connection."),
});

/** Bangla recognition; it also catches common English words, which the parser understands. */
export const VOICE_LANG = "bn-BD";

/**
 * Hand-off from the voice page to the chat: the voice page stores what was said here and
 * navigates to "/", where the chat sends it once and removes it.
 */
export const PENDING_KEY = "walletbot:pending-message";

export interface PendingMessage {
  text: string;
  source: "text" | "voice";
}

export function takePendingMessage(): PendingMessage | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_KEY);
    const p = JSON.parse(raw) as Partial<PendingMessage>;
    if (typeof p.text !== "string" || !p.text.trim()) return null;
    return { text: p.text, source: p.source === "voice" ? "voice" : "text" };
  } catch {
    return null;
  }
}
