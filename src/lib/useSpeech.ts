"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLang, useT } from "@/components/LangProvider";
import { getSpeechCtor, joinHeard, noopSubscribe, voiceErrors, VOICE_LANG, type SpeechRecognitionLike } from "./speech";

/** How many times in a row listening may restart without hearing anything new before it gives up. */
const QUIET_RESTARTS = 6;

/**
 * Speech input in the page's language. `start` begins listening; `stop` ends it and hands what was
 * heard to `onHeard`; `cancel` ends it and drops it.
 *
 * With `keepGoing` (notes) it listens until the person taps done, not just one sentence: phones
 * stop listening after a short pause, so it starts again at once and keeps what was said so far.
 */
export function useSpeech(onHeard: (text: string) => void, { keepGoing = false } = {}) {
  const t = useT();
  const lang = useLang();
  const supported = useSyncExternalStore(noopSubscribe, () => getSpeechCtor() !== null, () => true);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelled = useRef(false);
  const stopping = useRef(false);
  const handler = useRef(onHeard);

  useEffect(() => {
    handler.current = onHeard;
  });
  useEffect(
    () => () => {
      cancelled.current = true;
      recRef.current?.abort();
    },
    [],
  );

  function start() {
    const Ctor = getSpeechCtor();
    if (!Ctor || recRef.current) return;
    setError("");
    setInterim("");
    cancelled.current = false;
    stopping.current = false;

    // Android Chrome repeats earlier words in continuous mode, so there each sentence is its own
    // session and the restart below joins them.
    const android = /Android/i.test(navigator.userAgent);
    /** What earlier sessions heard (keepGoing only). */
    let kept = "";
    let quiet = 0;
    let failed = false;

    const listen = () => {
      const rec = new Ctor();
      rec.lang = lang === "en" ? "en-IN" : VOICE_LANG;
      rec.interimResults = true;
      rec.continuous = keepGoing && !android;

      let heard = "";
      rec.onresult = (e) => {
        const pieces: string[] = [];
        for (let i = 0; i < e.results.length; i++) pieces.push(e.results[i][0].transcript);
        heard = joinHeard(pieces);
        setInterim(joinHeard([kept, heard]));
      };
      rec.onerror = (e) => {
        if (e.error === "aborted") return;
        // A pause is no failure while it keeps going: it just listens again.
        if (keepGoing && e.error === "no-speech") return;
        failed = true;
        setError(voiceErrors(t)[e.error] ?? t("ভয়েস কাজ করেনি। আবার চেষ্টা করুন।", "Voice didn't work. Please try again."));
      };
      rec.onend = () => {
        quiet = heard ? 0 : quiet + 1;
        kept = joinHeard([kept, heard]);
        if (keepGoing && !failed && !cancelled.current && !stopping.current && quiet < QUIET_RESTARTS) {
          try {
            listen();
            return;
          } catch {
            // Could not listen again: finish with what was heard.
          }
        }
        recRef.current = null;
        setListening(false);
        if (failed || cancelled.current) return;
        if (kept) handler.current(kept);
        else setError(t("কিছু শুনতে পাইনি। আবার মাইক চেপে বলুন।", "I didn't hear anything. Tap the mic and say it again."));
      };

      recRef.current = rec;
      rec.start();
    };

    setListening(true);
    try {
      listen();
    } catch {
      recRef.current = null;
      setListening(false);
      setError(t("ভয়েস শুরু করা যায়নি। আবার চেষ্টা করুন।", "Couldn't start voice. Please try again."));
    }
  }

  function stop() {
    stopping.current = true;
    recRef.current?.stop();
  }

  function cancel() {
    cancelled.current = true;
    recRef.current?.abort();
  }

  return { supported, listening, interim, error, clearError: () => setError(""), start, stop, cancel };
}
