"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { colorFor } from "@/lib/categories";
import type { ParsedEntry } from "@/lib/parse";
import type { HistoryMsg } from "@/lib/queries";
import {
  getSpeechCtor,
  noopSubscribe,
  takePendingMessage,
  VOICE_ERRORS,
  VOICE_LANG,
  type SpeechRecognitionLike,
} from "@/lib/speech";
import { cancelChatMessage, clearChatHistory } from "./chat-actions";

type Msg =
  | { id: number; kind: "user"; text: string; at: number | null }
  | { id: number; kind: "bot"; text: string; at: number | null }
  | {
      id: number;
      kind: "entries";
      entries: ParsedEntry[];
      rawText: string;
      source: "text" | "voice";
      dbId: string | null; // chat_messages row, so status survives a reload
      status: "pending" | "saving" | "saved" | "cancelled" | "error";
      at: number | null;
    };

function welcome(name: string): Msg {
  const hello = name ? `আসসালামু আলাইকুম, ${name}!` : "আসসালামু আলাইকুম!";
  return {
    id: 0,
    kind: "bot",
    at: null,
    text: `${hello} আজকের হিসাব লিখুন বা মাইকে বলুন, আমি ক্যাটাগরি অনুযায়ী সাজিয়ে দেব। যেমন: “বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা”।`,
  };
}

function fromHistory(h: HistoryMsg, id: number): Msg {
  const at = Date.parse(h.at);
  const time = Number.isNaN(at) ? null : at;
  if (h.kind === "entries") {
    return {
      id,
      kind: "entries",
      entries: h.entries ?? [],
      rawText: h.rawText ?? "",
      source: h.source,
      dbId: h.id,
      status: h.status ?? "pending",
      at: time,
    };
  }
  return { id, kind: h.kind, text: h.text ?? "", at: time };
}

const QUICK = [
  "রিকশা ভাড়া ৬০ টাকা",
  "চা নাস্তা ৩০ টাকা",
  "বাজারে ৫০০ টাকা খরচ করলাম",
  "বেতন পেলাম ৪২০০০ টাকা",
];

const bn = (n: number) => n.toLocaleString("bn-BD");
const bnDigits = (s: string) => s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

// Times are formatted by hand in Dhaka time so the server render and the browser agree.
const dhakaParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(ms: number) {
  const p = Object.fromEntries(dhakaParts.formatToParts(ms).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: p.minute };
}

function timeLabel(ms: number) {
  const { hour, minute } = parts(ms);
  const period =
    hour < 4 ? "রাত" : hour < 6 ? "ভোর" : hour < 12 ? "সকাল" : hour < 15 ? "দুপুর" : hour < 18 ? "বিকাল" : hour < 20 ? "সন্ধ্যা" : "রাত";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${period} ${bnDigits(`${h12}:${minute}`)}`;
}

const MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

function dayLabel(day: string, now: number) {
  if (day === parts(now).day) return "আজ";
  if (day === parts(now - 86_400_000).day) return "গতকাল";
  const [y, m, d] = day.split("-").map(Number);
  return `${bnDigits(String(d))} ${MONTHS[m - 1]}${y === Number(parts(now).day.slice(0, 4)) ? "" : ` ${bnDigits(String(y))}`}`;
}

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

function Stamp({ at, light = false }: { at: number | null; light?: boolean }) {
  if (at === null) return null;
  return (
    <span
      className={`float-right ml-3 mt-2 text-[11px] leading-none ${light ? "text-[#3d5a4c]" : "text-muted"}`}
    >
      {timeLabel(at)}
    </span>
  );
}

const MicIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="3" width="6" height="12" rx="3" />
    <path d="M5 11a7 7 0 0014 0M12 18v3" />
  </svg>
);

/** The small triangle on the first bubble of a group, like a speech bubble's point. */
function Tail({ side, color }: { side: "left" | "right"; color: string }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute top-0 h-3 w-2.5 ${side === "right" ? "-right-2" : "-left-2"}`}
      style={{
        background: color,
        clipPath:
          side === "right" ? "polygon(0 0, 100% 0, 0 100%)" : "polygon(0 0, 100% 0, 100% 100%)",
      }}
    />
  );
}

// Faint taka and coin marks tiled behind the chat.
const WALLPAPER = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" fill="none" stroke="#d6e0d7" stroke-width="1.2" stroke-linecap="round"><circle cx="20" cy="22" r="8"/><path d="M17 18h6M17 22h5M20 18v9"/><path d="M78 30l8-8M86 22l-1 6M86 22l-6 1"/><rect x="62" y="70" width="18" height="12" rx="2"/><path d="M62 74h18"/><circle cx="28" cy="88" r="5"/><circle cx="34" cy="94" r="5"/><path d="M100 96v-10M95 91h10"/></svg>',
)}")`;

const USER_BG = "#d4f0dd";

export default function ChatClient({
  name,
  history,
}: {
  name: string;
  history: HistoryMsg[];
}) {
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    welcome(name),
    ...history.map((h, i) => fromHistory(h, i + 1)),
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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
  }, [msgs, busy]);

  useEffect(() => () => recRef.current?.abort(), []);

  // A message recorded on the voice page arrives here once.
  useEffect(() => {
    const pending = takePendingMessage();
    if (pending) void send(pending.text, pending.source);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const id = () => nextId.current++;
  const hasUserMsgs = msgs.some((m) => m.kind !== "bot" || m.id !== 0);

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
    rec.lang = VOICE_LANG;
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
    setMsgs((all) => [...all, { id: id(), kind: "user", text: clean, at: Date.now() }]);

    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, source }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: { entries: ParsedEntry[]; reply: string; messageId: string | null } =
        await res.json();

      const at = Date.now();
      setMsgs((all) => [
        ...all,
        { id: id(), kind: "bot", text: data.reply, at },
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
                at,
              },
            ]
          : []),
      ]);
    } catch {
      setMsgs((all) => [
        ...all,
        {
          id: id(),
          kind: "bot",
          text: "দুঃখিত, এখন বুঝতে পারছি না। একটু পরে আবার চেষ্টা করুন।",
          at: Date.now(),
        },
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
      setMsgs([welcome(name)]);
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

  // Day separators between messages from different days.
  const now = Date.now();
  let lastDay = "";

  return (
    <div className="relative flex h-full w-full flex-col overflow-x-hidden">
      <header className="flex items-center gap-3 bg-brand px-3 py-2.5 text-white">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-brand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 7a2 2 0 012-2h11a1 1 0 011 1v2M4 7v11a2 2 0 002 2h13a1 1 0 001-1v-3M4 7h15a1 1 0 011 1v3" />
            <path d="M20 11h-4a2 2 0 000 4h4z" />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold leading-tight">WalletBot</h1>
          <p className="truncate text-xs text-white/85" aria-live="polite">
            {busy ? "লিখছে…" : listening ? "শুনছে…" : "আপনার হিসাবের সহকারী"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="মেনু"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </button>
      </header>

      {menuOpen && (
        <>
          <button
            type="button"
            aria-label="মেনু বন্ধ করুন"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 z-10 cursor-default"
          />
          <div
            role="menu"
            className="absolute right-3 top-14 z-20 w-52 overflow-hidden rounded-2xl border border-line bg-card py-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              disabled={!hasUserMsgs || busy || clearing}
              onClick={() => {
                setMenuOpen(false);
                setClearError(false);
                setConfirmClear(true);
              }}
              className="flex min-h-12 w-full items-center gap-3 px-4 text-left disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
              </svg>
              চ্যাট মুছে ফেলুন
            </button>
            <form action="/auth/signout" method="post">
              <button
                role="menuitem"
                className="flex min-h-12 w-full items-center gap-3 px-4 text-left"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 4h3a2 2 0 012 2v12a2 2 0 01-2 2h-3M10 17l-5-5 5-5M5 12h11" />
                </svg>
                লগআউট
              </button>
            </form>
          </div>
        </>
      )}

      <div
        className="flex min-h-0 flex-1 flex-col"
        style={{
          backgroundColor: "#e9eee8",
          backgroundImage: WALLPAPER,
          backgroundSize: "160px 160px",
        }}
      >
        {confirmClear && (
          <div
            role="alertdialog"
            aria-label="চ্যাট মুছে ফেলার নিশ্চিতকরণ"
            className="mx-3 mt-3 rounded-2xl border border-line bg-card p-4 shadow-sm"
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

        <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden px-4 py-3">
          {msgs.map((m, idx) => {
            const side = m.kind === "user" ? "right" : "left";
            const prev = msgs[idx - 1];
            const prevSide = prev ? (prev.kind === "user" ? "right" : "left") : null;
            let separator = null;
            if (m.at !== null) {
              const day = parts(m.at).day;
              if (day !== lastDay) {
                lastDay = day;
                separator = (
                  <p className="my-2 self-center rounded-lg bg-[#dbe6dd] px-3 py-1 text-xs font-semibold text-[#3d5a4c] shadow-sm">
                    {dayLabel(day, now)}
                  </p>
                );
              }
            }

            const first = separator !== null || side !== prevSide;
            const corner = first ? (side === "right" ? "rounded-tr-none" : "rounded-tl-none") : "";
            const gap = idx === 0 ? "" : first ? "mt-3" : "mt-1";

            let bubble;
            if (m.kind === "user") {
              bubble = (
                <div
                  className={`relative max-w-[80%] self-end rounded-lg ${corner} ${gap} px-2.5 py-1.5 text-[15px] leading-relaxed shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]`}
                  style={{ background: USER_BG }}
                >
                  {first && <Tail side="right" color={USER_BG} />}
                  {m.text}
                  <Stamp at={m.at} light />
                </div>
              );
            } else if (m.kind === "bot") {
              bubble = (
                <div
                  className={`relative max-w-[84%] self-start rounded-lg ${corner} ${gap} bg-card px-2.5 py-1.5 text-[15px] leading-relaxed shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]`}
                >
                  {first && <Tail side="left" color="#ffffff" />}
                  {m.text}
                  <Stamp at={m.at} />
                  {m.id === 0 && !hasUserMsgs && (
                    <div className="clear-both flex flex-wrap gap-1.5 pt-2">
                      {QUICK.map((q) => (
                        <button
                          key={q}
                          onClick={() => send(q)}
                          disabled={busy}
                          className="min-h-9 rounded-full border border-brand/40 px-3 text-sm font-semibold text-brand disabled:opacity-60"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            } else {
              bubble = (
                <div
                  className={`relative w-[88%] self-start rounded-lg ${corner} ${gap} bg-card p-2.5 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]`}
                >
                  {first && <Tail side="left" color="#ffffff" />}
                  <ul className="flex flex-col divide-y divide-line">
                    {m.entries.map((e, i) => (
                      <li key={i} className="flex items-center gap-3 py-2">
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
                  <div className="clear-both">
                    <Stamp at={m.at} />
                  </div>
                </div>
              );
            }

            return (
              <div key={m.id} className="contents">
                {separator}
                {bubble}
              </div>
            );
          })}
          {busy && (
            <div
              className="relative mt-3 flex items-center gap-1 self-start rounded-lg rounded-tl-none bg-card px-4 py-3 shadow-[0_1px_0.5px_rgba(0,0,0,0.13)]"
              aria-label="উত্তর লিখছে"
            >
              <Tail side="left" color="#ffffff" />
              {[0, 150, 300].map((d) => (
                <span
                  key={d}
                  className="h-2 w-2 animate-bounce rounded-full bg-muted"
                  style={{ animationDelay: `${d}ms` }}
                />
              ))}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {listening && (
          <div
            role="status"
            className="mx-3 mb-1 flex items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-white"
          >
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-brand opacity-60" />
              <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-brand">
                <MicIcon size={20} />
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs opacity-70">শুনছি… বলুন</p>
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
          <p role="alert" className="mx-4 mb-1 text-sm font-semibold text-[#c2432b]">
            {voiceError}
          </p>
        )}

        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            send(draft);
          }}
          className="flex items-center gap-2 px-2 pb-2 pt-1"
        >
          <div className="flex min-h-12 min-w-0 flex-1 items-center rounded-full bg-card px-4 shadow-sm">
            <input
              aria-label="হিসাব লিখুন"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={500}
              placeholder="হিসাব লিখুন…"
              disabled={listening}
              className="h-12 min-w-0 flex-1 bg-transparent outline-none disabled:opacity-60"
            />
          </div>
          {draft.trim() || !voiceSupported ? (
            <button
              type="submit"
              aria-label="পাঠান"
              disabled={busy || !draft.trim()}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-sm disabled:opacity-50"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              aria-label={listening ? "থামিয়ে পাঠান" : "ভয়েসে বলুন"}
              onClick={listening ? stopVoice : startVoice}
              disabled={busy}
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-sm disabled:opacity-50"
            >
              <MicIcon />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
