"use client";

import { Check, Mic, Plus, Sparkles, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AiControls, AiScreen, VoicePanel } from "@/components/AiScreen";
import { useAppUI } from "@/components/AppUI";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { money } from "@/lib/format";
import type { Lang, T } from "@/lib/i18n";
import type { ParsedEntry } from "@/lib/parse";
import type { HistoryMsg } from "@/lib/queries";
import { shrinkPhoto } from "@/lib/image";
import { takePendingMessage } from "@/lib/speech";
import { useSpeech } from "@/lib/useSpeech";
import { nameIn } from "@/lib/categories";
import { walletLabel, walletMeta } from "@/lib/wallets";
import { cancelChatMessage, clearChatHistory } from "../chat-actions";

export interface ChatContext {
  income: number;
  expense: number;
  toReceive: number;
  toPay: number;
}

type Msg =
  | { id: number; kind: "user"; text: string; at: number | null; voice?: boolean }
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

function welcome(name: string, t: T): Msg {
  const hello = name
    ? t(`আসসালামু আলাইকুম, ${name}!`, `Hello, ${name}!`)
    : t("আসসালামু আলাইকুম!", "Hello!");
  return {
    id: 0,
    kind: "bot",
    at: null,
    text: t(
      `${hello} আজকের হিসাব লিখুন বা মাইকে বলুন, আমি ক্যাটাগরি অনুযায়ী সাজিয়ে দেব। যেমন: “বাজারে ৫০০ টাকা, রিকশা ৬০ টাকা”।`,
      `${hello} Type or say today's spending and I'll sort it into categories. For example: "Groceries 500, rickshaw 60".`,
    ),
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

const QUICK = (t: T) => [
  t("রিকশা ভাড়া ৬০ টাকা", "Rickshaw fare 60"),
  t("চা নাস্তা ৩০ টাকা", "Tea and snacks 30"),
  t("বাজারে ৫০০ টাকা খরচ করলাম", "Spent 500 on groceries"),
  t("বেতন পেলাম ৪২০০০ টাকা", "Got my salary, 42000"),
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

function timeLabel(ms: number, lang: Lang) {
  const { hour, minute } = parts(ms);
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  if (lang === "en") return `${h12}:${minute} ${hour < 12 ? "am" : "pm"}`;
  const period =
    hour < 4 ? "রাত" : hour < 6 ? "ভোর" : hour < 12 ? "সকাল" : hour < 15 ? "দুপুর" : hour < 18 ? "বিকাল" : hour < 20 ? "সন্ধ্যা" : "রাত";
  return `${period} ${bnDigits(`${h12}:${minute}`)}`;
}

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];

function dayLabel(day: string, now: number, lang: Lang) {
  const en = lang === "en";
  if (day === parts(now).day) return en ? "Today" : "আজ";
  if (day === parts(now - 86_400_000).day) return en ? "Yesterday" : "গতকাল";
  const [y, m, d] = day.split("-").map(Number);
  if (en) return `${d} ${MONTHS_EN[m - 1]}${y === Number(parts(now).day.slice(0, 4)) ? "" : ` ${y}`}`;
  return `${bnDigits(String(d))} ${MONTHS[m - 1]}${y === Number(parts(now).day.slice(0, 4)) ? "" : ` ${bnDigits(String(y))}`}`;
}

const TYPE_LABEL = (t: T): Record<ParsedEntry["type"], string> => ({
  expense: t("খরচ", "Expense"),
  income: t("আয়", "Income"),
  debt_lent: t("ধার দিয়েছি", "Lent"),
  debt_borrowed: t("ধার নিয়েছি", "Borrowed"),
});

const isDebt = (e: ParsedEntry) => e.type === "debt_lent" || e.type === "debt_borrowed";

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
  const t = useT();
  const lang = useLang();
  const { openEntry, confirm, toast } = useAppUI();
  const [msgs, setMsgs] = useState<Msg[]>(() => [welcome(name, t), ...history.map((h, i) => fromHistory(h, i + 1))]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(history.length + 1);
  const endRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const speech = useSpeech((text) => void send(text, "voice"));
  // "Type" while listening moves what was heard into a fresh text box.
  const [typed, setTyped] = useState({ key: 0, text: "" });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  // A message handed over from another page arrives here once; so does text shared into the
  // installed app from another app (a bKash/Nagad SMS), sent to /chat?text=… by the manifest.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = [params.get("title"), params.get("text")].filter((s) => s?.trim()).join("\n").trim().slice(0, 1000);
    if (shared) {
      window.history.replaceState(null, "", window.location.pathname);
      void send(shared, "text");
      return;
    }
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
    setMsgs((all) => [...all, { id: id(), kind: "user", text: clean, at: Date.now(), voice: source === "voice" }]);

    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, source }),
      });
      await showReply(res, clean, source);
    } catch {
      setMsgs((all) => [
        ...all,
        { id: id(), kind: "bot", text: t("দুঃখিত, এখন বুঝতে পারছি না। একটু পরে আবার চেষ্টা করুন।", "Sorry, I can't understand right now. Please try again in a bit."), at: Date.now() },
      ]);
    } finally {
      setBusy(false);
    }
  }

  /** A receipt photo: shrunk here, read by the AI, answered like a typed message. */
  async function sendPhoto(file: File) {
    if (busy) return;
    setBusy(true);
    const label = t("📷 রসিদের ছবি", "📷 Receipt photo");
    setMsgs((all) => [...all, { id: id(), kind: "user", text: label, at: Date.now() }]);
    try {
      const photo = await shrinkPhoto(file);
      const res = await fetch("/api/receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: photo.data, type: photo.type }),
      });
      await showReply(res, label, "text");
    } catch {
      setMsgs((all) => [
        ...all,
        { id: id(), kind: "bot", text: t("ছবিটি পড়া গেল না। আরও পরিষ্কার ছবি দিয়ে আবার চেষ্টা করুন।", "Couldn't read that photo. Try again with a clearer one."), at: Date.now() },
      ]);
    } finally {
      setBusy(false);
    }
  }

  /** The bot's reply and the entries card for an answer from /api/parse or /api/receipt. */
  async function showReply(res: Response, rawText: string, source: "text" | "voice") {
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
              rawText,
              source,
              dbId: data.messageId,
              status: "pending" as const,
              at,
            },
          ]
        : []),
    ]);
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
      const data: { warnings?: string[] } = await res.json().catch(() => ({}));
      if (data.warnings?.length) {
        setMsgs((all) => [...all, { id: id(), kind: "bot", text: `⚠ ${data.warnings!.join("\n⚠ ")}`, at: Date.now() }]);
      }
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
      title: t("চ্যাট মুছে ফেলবেন?", "Clear the chat?"),
      message: t(
        "চ্যাটের সব মেসেজ মুছে যাবে। সেভ করা হিসাব মুছবে না, তবে সেভ না করা কার্ডগুলো চলে যাবে।",
        "All chat messages will be deleted. Saved entries stay, but unsaved cards will be lost.",
      ),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, clear"),
      onConfirm: async () => {
        const { ok } = await clearChatHistory().catch(() => ({ ok: false }));
        if (ok) setMsgs([welcome(name, t)]);
        toast(ok ? t("চ্যাট মুছে নতুন শুরু হয়েছে", "Chat cleared") : t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't clear. Please try again."));
      },
    });
  }

  const now = Date.now();
  let lastDay = "";

  return (
    <AiScreen
      dateLine={dateLine}
      title={t("AI চ্যাট", "AI chat")}
      back={{ href: "/voice", label: t("আজকের হিসাব", "Today's entries") }}
      listening={speech.listening}
      aside={
        <span className="shrink-0 rounded-full border border-[#DDE3DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#5B6B63]">
          {t("ব্যালেন্স", "Balance")} <b className="font-num text-slate-900">{money(context.income - context.expense)}</b>
        </span>
      }
      menu={hasUserMsgs ? [{ label: t("চ্যাট মুছে নতুন শুরু", "Clear chat and start over"), onSelect: askClear, danger: true }] : []}
      controls={
        speech.listening ? (
          <VoicePanel
            heard={speech.interim}
            onStop={speech.stop}
            onCancel={speech.cancel}
            onType={() => {
              const heard = speech.interim;
              speech.cancel();
              setTyped((p) => ({ key: p.key + 1, text: heard }));
            }}
          />
        ) : (
          <AiControls
            key={typed.key}
            initialDraft={typed.text}
            micStartsListening
            listening={speech.listening}
            supported={speech.supported}
            disabled={busy}
            onMicStart={() => speech.start()}
            onMicStop={speech.stop}
            onSend={(text) => void send(text)}
            side={{ label: t("ফর্মে যোগ", "Add with form"), icon: Plus, onClick: () => openEntry() }}
            startWriting
            placeholder={t("হিসাব লিখুন…", "Type an entry…")}
            onPhoto={() => photoRef.current?.click()}
          />
        )
      }
    >
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void sendPhoto(file);
        }}
      />
      <div className="flex min-h-0 flex-1 flex-col">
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
                      {dayLabel(day, now, lang)}
                    </span>
                  </div>
                );
              }
            }

            let bubble;
            if (m.kind === "user") {
              bubble = (
                <div className="flex animate-msg justify-end">
                  <div className="max-w-[80%] whitespace-pre-wrap wrap-break-word rounded-3xl rounded-br-lg bg-emerald-600 px-4 py-2.5 text-sm leading-relaxed text-white">
                    {m.voice && <Mic className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" aria-label={t("বলে পাঠানো", "Sent by voice")} />}
                    {m.text}
                    {m.at !== null && <span className="ml-2 align-bottom text-[10px] text-white/70">{timeLabel(m.at, lang)}</span>}
                  </div>
                </div>
              );
            } else if (m.kind === "bot") {
              bubble = (
                <div className="flex animate-msg items-end gap-2">
                  <BotAvatar />
                  <div className="max-w-[82%] wrap-break-word rounded-3xl rounded-bl-lg border border-slate-200/70 bg-white px-4 py-2.5 text-sm leading-relaxed text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,.04)]">
                    {m.text}
                    {m.at !== null && <span className="ml-2 align-bottom text-[10px] text-slate-400">{timeLabel(m.at, lang)}</span>}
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
                                {debt
                                  ? `${e.person || t("অজানা", "Unknown")} — ${e.type === "debt_lent" ? t("পাবো", "To get") : t("দেবো", "To pay")}`
                                  : e.note || nameIn(e.category, lang)}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {debt
                                  ? t("বাকি/পাওনা তালিকায়", "Goes to the dues list")
                                  : `${catalog.categoryLabel(e.category, e.subcategory, lang)} · ${walletLabel(walletMeta(e.wallet), lang)} · ${TYPE_LABEL(t)[e.type]}`}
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
                          {m.status === "saving"
                            ? t("সেভ হচ্ছে…", "Saving…")
                            : m.status === "saved"
                              ? t("সংরক্ষিত হয়েছে", "Saved")
                              : t("বাতিল করা হয়েছে", "Cancelled")}
                        </span>
                      ) : (
                        <>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {m.status === "error" ? (
                              <span className="text-rose-600">{t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.")}</span>
                            ) : (
                              t("ঠিক আছে তো?", "Look right?")
                            )}
                          </span>
                          <span className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => cancel(m)}
                              className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-600"
                            >
                              {t("বাতিল", "Cancel")}
                            </button>
                            <button
                              type="button"
                              onClick={() => save(m)}
                              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              {t("সেভ করুন", "Save")}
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
                <span className="typing inline-flex gap-1 py-1.5" aria-label={t("লিখছে", "Typing")}>
                  <i />
                  <i />
                  <i />
                </span>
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
            {QUICK(t).map((q) => (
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
      </div>
    </AiScreen>
  );
}
