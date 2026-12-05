"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { colorFor } from "@/lib/categories";
import type { ParsedEntry } from "@/lib/parse";
import type { HistoryMsg } from "@/lib/queries";
import { cancelChatMessage, clearChatHistory } from "./chat-actions";

// Web Speech API is not in TypeScript's DOM lib, so type just what we use.
interface SpeechRecognitionLike {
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

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noopSubscribe = () => () => {};

const VOICE_ERRORS: Record<string, string> = {
  "not-allowed": "মাইক্রোফোনের অনুমতি দিন (ব্রাউজারের অ্যাড্রেস বারে)।",
  "service-not-allowed": "মাইক্রোফোনের অনুমতি দিন (ব্রাউজারের অ্যাড্রেস বারে)।",
  "no-speech": "কিছু শুনতে পাইনি। আবার বলুন।",
  "audio-capture": "মাইক্রোফোন পাওয়া যায়নি।",
  network: "ভয়েসের জন্য ইন্টারনেট সংযোগ লাগবে।",
};

type Msg =
  | { id: number; kind: "user"; text: string }
  | { id: number; kind: "bot"; text: string }
  | {
      id: number;
      kind: "entries";
      entries: ParsedEntry[];
      rawText: string;
      source: "text" | "voice";
      dbId: string | null; // chat_messages row, so status survives a reload
      status: "pending" | "saving" | "saved" | "cancelled" | "error";
    };

const WELCOME: Msg = {
  id: 0,
  kind: "bot",
  text: "আসসালামু আলাইকুম! আজকের হিসাব লিখুন, আমি ক্যাটাগরি অনুযায়ী সাজিয়ে দেব। যেমন: “বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা”।",
};

function fromHistory(h: HistoryMsg, id: number): Msg {
  if (h.kind === "entries") {
    return {
      id,
      kind: "entries",
      entries: h.entries ?? [],
      rawText: h.rawText ?? "",
      source: h.source,
      dbId: h.id,
      status: h.status ?? "pending",
    };
  }
  return { id, kind: h.kind, text: h.text ?? "" };
}

const QUICK = [
  "রিকশা ভাড়া ৬০ টাকা",
  "চা নাস্তা ৩০ টাকা",
  "বাজারে ৫০০ টাকা খরচ করলাম",
  "বেতন পেলাম ৪২০০০ টাকা",
];

const bn = (n: number) => n.toLocaleString("bn-BD");

const TYPE_LABEL: Record<ParsedEntry["type"], string> = {
  expense: "খরচ",
  income: "আয়",
  debt_lent: "ধার দিয়েছি",
  debt_borrowed: "ধার নিয়েছি",
};

function amountText(e: ParsedEntry) {
  const sign = e.type === "expense" ? "−" : e.type === "income" ? "+" : "";
  return `${sign} ৳ ${bn(e.amount)}`;
}

function amountColor(e: ParsedEntry) {
  if (e.type === "expense" || e.type === "debt_borrowed") return "#c2432b";
  return "#12805a";
}

export default function ChatClient({
  name,
  history,
}: {
  name: string;
  history: HistoryMsg[];
}) {
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    WELCOME,
    ...history.map((h, i) => fromHistory(h, i + 1)),
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState(false);
  const nextId = useRef(history.length + 1);
  const endRef = useRef<HTMLDivElement>(null);

  const voiceSupported = useSyncExternalStore(
    noopSubscribe,
    () => getSpeechCtor() !== null,
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  useEffect(() => () => recRef.current?.abort(), []);

  const id = () => nextId.current++;

  function patch(msgId: number, change: Partial<Extract<Msg, { kind: "entries" }>>) {
    setMsgs((all) =>
      all.map((m) => (m.id === msgId && m.kind === "entries" ? { ...m, ...change } : m)),
    );
  }

  function startVoice() {
    const Ctor = getSpeechCtor();
    if (!Ctor || listening || busy) return;

    setVoiceError("");
    setInterim("");
    cancelledRef.current = false;

    const rec = new Ctor();
    rec.lang = "bn-BD";
    rec.interimResults = true;
    rec.continuous = false;

    let heard = "";
    rec.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      heard = text.trim();
      setInterim(heard);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      setVoiceError(VOICE_ERRORS[e.error] ?? "ভয়েস কাজ করেনি। আবার চেষ্টা করুন।");
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      setInterim("");
      if (!cancelledRef.current && heard) void send(heard, "voice");
    };

    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setVoiceError("ভয়েস শুরু করা যায়নি। আবার চেষ্টা করুন।");
    }
  }

  function stopVoice() {
    recRef.current?.stop();
  }

  function cancelVoice() {
    cancelledRef.current = true;
    recRef.current?.abort();
  }

  async function send(text: string, source: "text" | "voice" = "text") {
    const clean = text.trim();
    if (!clean || busy) return;
    setDraft("");
    setBusy(true);
    setMsgs((all) => [...all, { id: id(), kind: "user", text: clean }]);

    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, source }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: { entries: ParsedEntry[]; reply: string; messageId: string | null } =
        await res.json();

      setMsgs((all) => [
        ...all,
        { id: id(), kind: "bot", text: data.reply },
        ...(data.entries.length > 0
          ? [
              {
                id: id(),
                kind: "entries" as const,
                entries: data.entries,
                rawText: clean,
                source,
                dbId: data.messageId,
                status: "pending" as const,
              },
            ]
          : []),
      ]);
    } catch {
      setMsgs((all) => [
        ...all,
        { id: id(), kind: "bot", text: "দুঃখিত, এখন বুঝতে পারছি না। একটু পরে আবার চেষ্টা করুন।" },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function save(m: Extract<Msg, { kind: "entries" }>) {
    patch(m.id, { status: "saving" });
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: m.entries,
          rawText: m.rawText,
          source: m.source,
          messageId: m.dbId,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      patch(m.id, { status: "saved" });
    } catch {
      patch(m.id, { status: "error" });
    }
  }

  async function clearChat() {
    setClearing(true);
    setClearError(false);
    try {
      const { ok } = await clearChatHistory();
      if (!ok) throw new Error("clear failed");
      setMsgs([WELCOME]);
      setConfirmClear(false);
    } catch {
      setClearError(true);
    } finally {
      setClearing(false);
    }
  }

  async function cancel(m: Extract<Msg, { kind: "entries" }>) {
    patch(m.id, { status: "cancelled" });
    if (m.dbId) {
      try {
        await cancelChatMessage(m.dbId);
      } catch {
        // Cancelled for this session; worst case it shows as pending again after a reload.
      }
    }
  }

  return (
    <div className="flex h-full w-full flex-col">
      <header className="flex items-center justify-between px-5 pb-3 pt-5">
        <div>
          <p className="text-sm text-muted">আসসালামু আলাইকুম</p>
          <h1 className="text-xl font-bold leading-tight">{name}</h1>
        </div>
        <div className="flex items-center gap-2">
          {msgs.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setClearError(false);
                setConfirmClear((v) => !v);
              }}
              disabled={busy || clearing}
              aria-label="চ্যাট মুছে ফেলুন"
              aria-expanded={confirmClear}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-muted disabled:opacity-50"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
              </svg>
            </button>
          )}
          <form action="/auth/signout" method="post">
            <button className="min-h-11 rounded-full border border-line bg-card px-4 text-sm font-semibold">
              লগআউট
            </button>
          </form>
        </div>
      </header>

      {confirmClear && (
        <div
          role="alertdialog"
          aria-label="চ্যাট মুছে ফেলার নিশ্চিতকরণ"
          className="mx-4 mb-2 rounded-3xl border border-line bg-card p-4"
        >
          <p className="text-sm">
            চ্যাটের সব মেসেজ মুছে যাবে। <span className="font-semibold">সেভ করা হিসাব মুছবে না।</span>{" "}
            যে কার্ডগুলো এখনো সেভ করেননি, সেগুলোও চলে যাবে।
          </p>
          {clearError && (
            <p role="alert" className="mt-2 text-sm font-semibold text-[#c2432b]">
              মোছা যায়নি। আবার চেষ্টা করুন।
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              disabled={clearing}
              className="min-h-11 flex-1 rounded-full border border-line font-semibold"
            >
              না
            </button>
            <button
              type="button"
              onClick={clearChat}
              disabled={clearing}
              className="min-h-11 flex-1 rounded-full bg-[#c2432b] font-semibold text-white disabled:opacity-60"
            >
              {clearing ? "মুছছি…" : "মুছে ফেলুন"}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-2">
        {msgs.map((m) => {
          if (m.kind === "user") {
            return (
              <div
                key={m.id}
                className="max-w-[80%] self-end rounded-[20px_20px_6px_20px] bg-brand px-4 py-2.5 text-white"
              >
                {m.text}
              </div>
            );
          }
          if (m.kind === "bot") {
            return (
              <div
                key={m.id}
                className="max-w-[84%] self-start rounded-[20px_20px_20px_6px] border border-line bg-card px-4 py-2.5"
              >
                {m.text}
              </div>
            );
          }
          return (
            <div
              key={m.id}
              className="w-[88%] self-start rounded-3xl border border-line bg-card p-3"
            >
              <ul className="flex flex-col divide-y divide-line">
                {m.entries.map((e, i) => (
                  <li key={i} className="flex items-center gap-3 py-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ background: colorFor(e.category) }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {e.category}
                        <span className="ml-2 text-xs font-normal text-muted">
                          {TYPE_LABEL[e.type]}
                        </span>
                      </p>
                      <p className="truncate text-xs text-muted">
                        {e.person ? `${e.person} · ` : ""}
                        {e.note} · {e.date}
                      </p>
                    </div>
                    <span className="font-bold" style={{ color: amountColor(e) }}>
                      {amountText(e)}
                    </span>
                  </li>
                ))}
              </ul>

              {m.status === "pending" || m.status === "error" ? (
                <div className="mt-2 flex flex-col gap-2">
                  {m.status === "error" && (
                    <p role="alert" className="text-sm text-[#c2432b]">
                      সেভ হয়নি। আবার চেষ্টা করুন।
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={() => cancel(m)}
                      className="min-h-11 flex-1 rounded-full border border-line font-semibold"
                    >
                      বাতিল
                    </button>
                    <button
                      onClick={() => save(m)}
                      className="min-h-11 flex-1 rounded-full bg-brand font-semibold text-white"
                    >
                      সেভ করুন
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-center text-sm font-semibold text-muted">
                  {m.status === "saving"
                    ? "সেভ হচ্ছে…"
                    : m.status === "saved"
                      ? "✓ সেভ হয়েছে"
                      : "বাতিল করা হয়েছে"}
                </p>
              )}
            </div>
          );
        })}
        {busy && (
          <div className="self-start rounded-[20px_20px_20px_6px] border border-line bg-card px-4 py-2.5 text-muted">
            বুঝে নিচ্ছি…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex gap-2 overflow-x-auto px-4 py-2">
        {QUICK.map((q) => (
          <button
            key={q}
            onClick={() => send(q)}
            disabled={busy}
            className="min-h-10 shrink-0 rounded-full border border-line bg-card px-4 text-sm disabled:opacity-60"
          >
            {q}
          </button>
        ))}
      </div>

      {listening && (
        <div
          role="status"
          className="mx-4 mb-2 flex items-center gap-3 rounded-3xl bg-foreground px-4 py-3 text-white"
        >
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-brand opacity-60" />
            <span className="relative h-10 w-10 rounded-full bg-brand" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs opacity-70">শুনছি… বাংলায় বলুন</p>
            <p className="truncate font-medium">{interim || "…"}</p>
          </div>
          <button
            onClick={cancelVoice}
            className="min-h-11 rounded-full px-3 text-sm font-semibold opacity-80"
          >
            বাতিল
          </button>
          <button
            onClick={stopVoice}
            className="min-h-11 rounded-full bg-white px-4 text-sm font-bold text-foreground"
          >
            পাঠান
          </button>
        </div>
      )}
      {voiceError && !listening && (
        <p role="alert" className="mx-5 mb-2 text-sm text-[#c2432b]">
          {voiceError}
        </p>
      )}

      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          send(draft);
        }}
        className="flex items-center gap-2 px-4 pb-4 pt-1"
      >
        <input
          aria-label="হিসাব লিখুন"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          placeholder="যেমন: রিকশা ভাড়া ৬০ টাকা"
          disabled={listening}
          className="h-12 min-w-0 flex-1 rounded-full border border-line bg-card px-5 outline-none focus:border-brand disabled:opacity-60"
        />
        {voiceSupported && (
          <button
            type="button"
            aria-label="ভয়েসে বলুন"
            onClick={listening ? stopVoice : startVoice}
            disabled={busy}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-foreground disabled:opacity-50"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#fff"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="3" width="6" height="12" rx="3" />
              <path d="M5 11a7 7 0 0014 0M12 18v3" />
            </svg>
          </button>
        )}
        <button
          type="submit"
          aria-label="পাঠান"
          disabled={busy || !draft.trim()}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-brand disabled:opacity-50"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
    </div>
  );
}
