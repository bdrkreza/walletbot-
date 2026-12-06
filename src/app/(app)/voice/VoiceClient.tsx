"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getSpeechCtor,
  noopSubscribe,
  PENDING_KEY,
  VOICE_ERRORS,
  VOICE_LANG,
  type PendingMessage,
  type SpeechRecognitionLike,
} from "@/lib/speech";

export interface TodayRow {
  id: string;
  kind: "expense" | "income";
  amount: number;
  note: string | null;
  category: string;
  color: string;
}

const bn = (n: number) => n.toLocaleString("bn-BD");

const BARS = [10, 22, 14, 28, 18, 8, 20];

export default function VoiceClient({ dateLabel, rows }: { dateLabel: string; rows: TodayRow[] }) {
  const router = useRouter();
  const supported = useSyncExternalStore(noopSubscribe, () => getSpeechCtor() !== null, () => true);

  const [listening, setListening] = useState(false);
  const [heardText, setHeardText] = useState("");
  const [error, setError] = useState("");
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => () => recRef.current?.abort(), []);

  const expense = rows.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);
  const income = rows.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0);

  function goToChat(text: string, source: PendingMessage["source"]) {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ text, source }));
    } catch {
      setError("পাঠানো যায়নি। চ্যাটে গিয়ে লিখে দিন।");
      return;
    }
    router.push("/");
  }

  function start() {
    const Ctor = getSpeechCtor();
    if (!Ctor || listening) return;
    setError("");
    setHeardText("");
    setWriting(false);

    const rec = new Ctor();
    rec.lang = VOICE_LANG;
    rec.interimResults = true;
    rec.continuous = false;

    let heard = "";
    let failed = false;
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      heard = text.trim();
      setHeardText(heard);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      failed = true;
      setError(VOICE_ERRORS[e.error] ?? "ভয়েস কাজ করেনি। আবার চেষ্টা করুন।");
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      if (!failed && heard) goToChat(heard, "voice");
    };

    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setError("ভয়েস শুরু করা যায়নি। আবার চেষ্টা করুন।");
    }
  }

  function stop() {
    recRef.current?.stop();
  }

  function cancel() {
    const rec = recRef.current;
    if (!rec) return;
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      setHeardText("");
    };
    rec.abort();
  }

  return (
    <div className="flex min-h-full flex-col px-4 pb-4 pt-5">
      <header className="px-1">
        <p className="text-sm text-muted">{dateLabel}</p>
        <h1 className="text-2xl font-bold leading-tight">আজকের হিসাব</h1>
      </header>

      {rows.length > 0 ? (
        <>
          <ul className="mt-3 max-h-64 overflow-y-auto rounded-3xl border border-line bg-card px-4 py-1">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.category}</p>
                  {r.note && <p className="truncate text-xs text-muted">{r.note}</p>}
                </div>
                <span className={`font-bold ${r.kind === "expense" ? "text-[#c2432b]" : "text-brand"}`}>
                  {r.kind === "expense" ? "−" : "+"} ৳ {bn(r.amount)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-col gap-0.5 px-2 text-[15px]">
            <p className="flex justify-between">
              <span className="text-muted">আজ মোট খরচ</span>
              <span className="font-bold">৳ {bn(expense)}</span>
            </p>
            {income > 0 && (
              <p className="flex justify-between">
                <span className="text-muted">আজ মোট আয়</span>
                <span className="font-bold text-brand">৳ {bn(income)}</span>
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="mt-3 rounded-3xl border border-dashed border-line px-4 py-6 text-center text-muted">
          আজ এখনো কোনো হিসাব নেই। নিচের মাইকে চেপে বলুন, যেমন “বাজারে ৫০০ টাকা”।
        </p>
      )}

      <div className="flex min-h-40 flex-1 flex-col items-center justify-center gap-3 py-4" aria-live="polite">
        {listening ? (
          <>
            <div className="max-w-xs rounded-2xl bg-foreground px-4 py-2.5 text-center text-white">
              <p className="text-xs opacity-75">শুনছি… বলুন</p>
              <p className="font-medium">{heardText ? `“${heardText}”` : "…"}</p>
            </div>
            <div className="flex h-7 items-end gap-1" aria-hidden="true">
              {BARS.map((h, i) => (
                <span
                  key={i}
                  className="w-1.5 animate-pulse rounded-full bg-brand"
                  style={{ height: h, animationDelay: `${i * 120}ms` }}
                />
              ))}
            </div>
          </>
        ) : error ? (
          <p role="alert" className="text-center text-sm font-semibold text-[#c2432b]">
            {error}
          </p>
        ) : !supported ? (
          <p className="text-center text-sm text-muted">এই ব্রাউজারে ভয়েস চলে না। Chrome ব্যবহার করুন, অথবা “লিখুন” চাপুন।</p>
        ) : null}

        {writing && !listening && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) goToChat(draft.trim(), "text");
            }}
            className="flex w-full items-center gap-2"
          >
            <input
              autoFocus
              aria-label="হিসাব লিখুন"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder="যেমন: রিকশা ভাড়া ৬০ টাকা"
              className="h-12 min-w-0 flex-1 rounded-full border border-line bg-card px-5 outline-none focus:border-brand"
            />
            <button
              type="submit"
              aria-label="পাঠান"
              disabled={!draft.trim()}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-50"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
        )}
      </div>

      <div className="flex items-start justify-between px-3">
        <button
          type="button"
          onClick={listening ? cancel : () => setWriting((v) => !v)}
          aria-pressed={listening ? undefined : writing}
          className="flex w-16 flex-col items-center gap-1 pt-5 text-sm"
        >
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-line bg-card">
            {listening ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <rect x="2" y="6" width="20" height="12" rx="2" />
                <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
              </svg>
            )}
          </span>
          {listening ? "বাতিল" : "লিখুন"}
        </button>

        <button
          type="button"
          onClick={listening ? stop : start}
          disabled={!supported}
          aria-label={listening ? "থামিয়ে পাঠান" : "বলা শুরু করুন"}
          className="flex flex-col items-center gap-2 text-sm font-bold text-brand disabled:opacity-50"
        >
          <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-brand text-white shadow-[0_0_0_10px_#d6eadf] transition active:scale-95">
            {listening && <span className="absolute inset-0 animate-ping rounded-full bg-brand opacity-30" />}
            <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="relative">
              {listening ? (
                <rect x="7" y="7" width="10" height="10" rx="2" />
              ) : (
                <>
                  <rect x="9" y="3" width="6" height="12" rx="3" />
                  <path d="M5 11a7 7 0 0014 0M12 18v3" />
                </>
              )}
            </svg>
          </span>
          <span className="mt-1">{listening ? "শেষ হলে আবার চাপুন" : "চাপ দিয়ে বলুন"}</span>
        </button>

        <Link href="/" className="flex w-16 flex-col items-center gap-1 pt-5 text-sm">
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-line bg-card">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" />
            </svg>
          </span>
          চ্যাট
        </Link>
      </div>
    </div>
  );
}
