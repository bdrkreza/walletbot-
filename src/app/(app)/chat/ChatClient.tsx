"use client";

import { Check, Plus, Sparkles, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AiControls, AiScreen, Wave } from "@/components/AiScreen";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { money } from "@/lib/format";
import type { ParsedEntry } from "@/lib/parse";
import type { HistoryMsg } from "@/lib/queries";
import { takePendingMessage } from "@/lib/speech";
import { useSpeech } from "@/lib/useSpeech";
import { walletMeta } from "@/lib/wallets";
import { cancelChatMessage, clearChatHistory } from "../chat-actions";

export interface ChatContext {
  income: number;
  expense: number;
  toReceive: number;
  toPay: number;
}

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

const isDebt = (e: ParsedEntry) => e.type === "debt_lent" || e.type === "debt_borrowed";

function Chip({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label} <b className="font-num text-slate-900">{money(value)}</b>
    </span>
  );
}

function BotAvatar() {
  return (
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white" aria-hidden="true">
      <Sparkles className="h-3.5 w-3.5" />
    </div>
  );
}

export default function ChatClient({
  name,
  history,
  context,
  dateLine,
}: {
  name: string;
  history: HistoryMsg[];
  context: ChatContext;
  dateLine: string;
}) {
  const catalog = useCatalog();
  const { openEntry, confirm, toast } = useAppUI();
  const [msgs, setMsgs] = useState<Msg[]>(() => [welcome(name), ...history.map((h, i) => fromHistory(h, i + 1))]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(history.length + 1);
  const endRef = useRef<HTMLDivElement>(null);
  const speech = useSpeech((text) => void send(text, "voice"));

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  // A message handed over from another page arrives here once.
  useEffect(() => {
    const pending = takePendingMessage();
    if (pending) void send(pending.text, pending.source);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const id = () => nextId.current++;
  const hasUserMsgs = msgs.some((m) => m.kind !== "bot" || m.id !== 0);

  function patch(msgId: number, change: Partial<Extract<Msg, { kind: "entries" }>>) {
    setMsgs((all) => all.map((m) => (m.id === msgId && m.kind === "entries" ? { ...m, ...change } : m)));
  }

  async function send(text: string, source: "text" | "voice" = "text") {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setMsgs((all) => [...all, { id: id(), kind: "user", text: clean, at: Date.now() }]);

    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, source }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: { entries: ParsedEntry[]; reply: string; messageId: string | null } = await res.json();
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
        { id: id(), kind: "bot", text: "দুঃখিত, এখন বুঝতে পারছি না। একটু পরে আবার চেষ্টা করুন।", at: Date.now() },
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
        body: JSON.stringify({ entries: m.entries, rawText: m.rawText, source: m.source, messageId: m.dbId }),
      });
      if (!res.ok) throw new Error(String(res.status));
      patch(m.id, { status: "saved" });
    } catch {
      patch(m.id, { status: "error" });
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

  function askClear() {
    confirm({
      title: "চ্যাট মুছে ফেলবেন?",
      message: "চ্যাটের সব মেসেজ মুছে যাবে। সেভ করা হিসাব মুছবে না, তবে সেভ না করা কার্ডগুলো চলে যাবে।",
      confirmLabel: "হ্যাঁ, মুছুন",
      onConfirm: async () => {
        const { ok } = await clearChatHistory().catch(() => ({ ok: false }));
        if (ok) setMsgs([welcome(name)]);
        toast(ok ? "চ্যাট মুছে নতুন শুরু হয়েছে" : "মোছা যায়নি। আবার চেষ্টা করুন।");
      },
    });
  }

  const now = Date.now();
  let lastDay = "";

  return (
    <AiScreen
      dateLine={dateLine}
      title="AI চ্যাট"
      back={{ href: "/voice", label: "আজকের হিসাব" }}
      listening={speech.listening}
      menu={hasUserMsgs ? [{ label: "চ্যাট মুছে নতুন শুরু", onSelect: askClear, danger: true }] : []}
      controls={
        <AiControls
          listening={speech.listening}
          supported={speech.supported}
          disabled={busy}
          onMicStart={() => speech.start()}
          onMicStop={speech.stop}
          onSend={(t) => void send(t)}
          side={{ label: "ফর্মে যোগ", icon: Plus, onClick: () => openEntry() }}
          startWriting
          placeholder="হিসাব লিখুন…"
        />
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-4 pb-2">
          <Chip label="ব্যালেন্স" value={context.income - context.expense} dot="bg-slate-900" />
          <Chip label="আয়" value={context.income} dot="bg-emerald-500" />
          <Chip label="ব্যয়" value={context.expense} dot="bg-rose-500" />
          <Chip label="পাবো" value={context.toReceive} dot="bg-amber-500" />
          <Chip label="দেবো" value={context.toPay} dot="bg-violet-500" />
        </div>

        <div className="no-scrollbar flex flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-3" aria-live="polite">
          {msgs.map((m) => {
            let separator = null;
            if (m.at !== null) {
              const day = parts(m.at).day;
              if (day !== lastDay) {
                lastDay = day;
                separator = (
                  <div className="text-center">
                    <span className="rounded-full border border-slate-200/70 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                      {dayLabel(day, now)}
                    </span>
                  </div>
                );
              }
            }

            let bubble;
            if (m.kind === "user") {
              bubble = (
                <div className="flex animate-msg justify-end">
                  <div className="max-w-[80%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-emerald-600 px-4 py-2.5 text-sm leading-relaxed text-white">
                    {m.text}
                    {m.at !== null && <span className="ml-2 align-bottom text-[10px] text-white/70">{timeLabel(m.at)}</span>}
                  </div>
                </div>
              );
            } else if (m.kind === "bot") {
              bubble = (
                <div className="flex animate-msg items-end gap-2">
                  <BotAvatar />
                  <div className="max-w-[82%] break-words rounded-3xl rounded-bl-lg border border-slate-200/70 bg-white px-4 py-2.5 text-sm leading-relaxed text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,.04)]">
                    {m.text}
                    {m.at !== null && <span className="ml-2 align-bottom text-[10px] text-slate-400">{timeLabel(m.at)}</span>}
                  </div>
                </div>
              );
            } else {
              const done = m.status === "saved" || m.status === "cancelled";
              bubble = (
                <div className="animate-msg pl-9">
                  <div className="max-w-[86%] rounded-3xl border border-slate-200/70 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,.04)]">
                    <ul className="space-y-2.5">
                      {m.entries.map((e, i) => {
                        const debt = isDebt(e);
                        const plus = e.type === "income" || e.type === "debt_lent";
                        return (
                          <li key={i} className="flex items-center gap-3">
                            {debt ? (
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                                <Users className="h-4 w-4" />
                              </span>
                            ) : (
                              <CatIcon name={e.category} size="lg" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-bold text-slate-900">
                                {debt ? `${e.person || "অজানা"} — ${e.type === "debt_lent" ? "পাবো" : "দেবো"}` : e.note || e.category}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {debt
                                  ? "বাকি/পাওনা তালিকায়"
                                  : `${catalog.categoryLabel(e.category, e.subcategory)} · ${walletMeta(e.wallet).label} · ${TYPE_LABEL[e.type]}`}
                              </p>
                            </div>
                            <span
                              className={`font-num text-sm font-extrabold ${plus ? "text-emerald-600" : "text-rose-600"} ${
                                m.status === "cancelled" ? "line-through opacity-50" : ""
                              }`}
                            >
                              {plus ? "+" : "-"}
                              {money(e.amount)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      {done || m.status === "saving" ? (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                            m.status === "saved" ? "text-emerald-700" : "text-slate-400"
                          }`}
                        >
                          {m.status === "saved" && <Check className="h-3.5 w-3.5" />}
                          {m.status === "saving" ? "সেভ হচ্ছে…" : m.status === "saved" ? "সংরক্ষিত হয়েছে" : "বাতিল করা হয়েছে"}
                        </span>
                      ) : (
                        <>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {m.status === "error" ? <span className="text-rose-600">সেভ হয়নি। আবার চেষ্টা করুন।</span> : "ঠিক আছে তো?"}
                          </span>
                          <span className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => cancel(m)}
                              className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                            >
                              বাতিল
                            </button>
                            <button
                              type="button"
                              onClick={() => save(m)}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              সেভ করুন
                            </button>
                          </span>
                        </>
                      )}
                    </div>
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
            <div className="flex animate-msg items-end gap-2">
              <BotAvatar />
              <div className="rounded-3xl rounded-bl-lg border border-slate-200/70 bg-white px-4 py-2.5">
                <span className="typing inline-flex gap-1 py-1.5" aria-label="লিখছে">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            </div>
          )}
          {speech.listening && (
            <div className="flex justify-end">
              <div className="max-w-[80%] rounded-3xl rounded-br-lg border border-dashed border-emerald-400 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
                {speech.interim || "শুনছি… বলুন"}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {speech.error && !speech.listening && (
          <p role="alert" className="px-4 pb-1 text-center text-xs font-semibold text-rose-600">
            {speech.error}
          </p>
        )}

        {!hasUserMsgs && (
          <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto px-3.5 pb-2">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                disabled={busy}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 disabled:opacity-60"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <Wave small />
      </div>
    </AiScreen>
  );
}
