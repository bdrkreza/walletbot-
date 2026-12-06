"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getSpeechCtor, noopSubscribe, VOICE_ERRORS, VOICE_LANG, type SpeechRecognitionLike } from "./speech";

/**
 * Bangla speech input. `start` begins listening; `stop` ends it and hands what was
 * heard to `onHeard`; `cancel` ends it and drops it.
 */
export function useSpeech(onHeard: (text: string) => void) {
  const supported = useSyncExternalStore(noopSubscribe, () => getSpeechCtor() !== null, () => true);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelled = useRef(false);
  const handler = useRef(onHeard);

  useEffect(() => {
    handler.current = onHeard;
  });
  useEffect(() => () => recRef.current?.abort(), []);

  function start() {
    const Ctor = getSpeechCtor();
    if (!Ctor || recRef.current) return;
    setError("");
    setInterim("");
    cancelled.current = false;

    const rec = new Ctor();
    rec.lang = VOICE_LANG;
    rec.interimResults = true;
    rec.continuous = false;

    let heard = "";
    let failed = false;
    rec.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      heard = t.trim();
      setInterim(heard);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      failed = true;
      setError(VOICE_ERRORS[e.error] ?? "ভয়েস কাজ করেনি। আবার চেষ্টা করুন।");
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      if (!failed && !cancelled.current && heard) handler.current(heard);
      else if (!failed && !cancelled.current) setError("কিছু শুনতে পাইনি। আবার মাইক চেপে বলুন।");
    };

    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      recRef.current = null;
      setListening(false);
      setError("ভয়েস শুরু করা যায়নি। আবার চেষ্টা করুন।");
    }
  }

  const stop = () => recRef.current?.stop();

  function cancel() {
    cancelled.current = true;
    recRef.current?.abort();
  }

  return { supported, listening, interim, error, clearError: () => setError(""), start, stop, cancel };
}
