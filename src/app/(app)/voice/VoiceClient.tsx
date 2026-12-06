"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { colorFor, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from "@/lib/categories";
import { parseAmountInput } from "@/lib/budget";
import type { EntryType, ParsedEntry } from "@/lib/parse";
import {
  getSpeechCtor,
  noopSubscribe,
  VOICE_ERRORS,
  VOICE_LANG,
  type SpeechRecognitionLike,
} from "@/lib/speech";
import { cancelChatMessage } from "../chat-actions";

const bn = (n: number) => n.toLocaleString("bn-BD");

const BARS = [10, 22, 14, 28, 18, 8, 20];
const EXAMPLES = ["চা ২০ টাকা", "রিকশা ভাড়া ৬০", "বেতন পেলাম ৪২০০০"];

const TYPE_LABEL: Record<EntryType, string> = {
  expense: "খরচ",
  income: "আয়",
  debt_lent: "ধার দিয়েছি",
  debt_borrowed: "ধার নিয়েছি",
};

const isDebt = (t: EntryType) => t === "debt_lent" || t === "debt_borrowed";
const title = (e: ParsedEntry) => (isDebt(e.type) ? e.person?.trim() || "অজানা" : e.category);
const colorOf = (e: ParsedEntry) =>
  isDebt(e.type) ? (e.type === "debt_lent" ? "#12805a" : "#c2432b") : colorFor(e.category);

type Phase = "idle" | "listening" | "thinking" | "review" | "saving" | "done";

interface Heard {
  text: string;
  source: "voice" | "text";
  reply: string;
  messageId: string | null;
}

export default function VoiceClient({
  dateLabel,
  todayExpense,
}: {
  dateLabel: string;
  todayExpense: number;
}) {
  const router = useRouter();
  const supported = useSyncExternalStore(noopSubscribe, () => getSpeechCtor() !== null, () => true);

  const [phase, setPhase] = useState<Phase>("idle");
  const [liveText, setLiveText] = useState("");
  const [error, setError] = useState("");
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [heard, setHeard] = useState<Heard | null>(null);
  const [entries, setEntries] = useState<ParsedEntry[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [savedCount, setSavedCount] = useState(0);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => () => recRef.current?.abort(), []);

  function reset() {
    setPhase("idle");
    setHeard(null);
    setEntries([]);
    setEditing(null);
    setLiveText("");
  }

  async function understand(text: string, source: Heard["source"]) {
    setPhase("thinking");
    setError("");
    setWriting(false);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, source }),
      });
      if (res.status === 429) throw new Error("rate");
      if (!res.ok) throw new Error(String(res.status));
      const data: { entries: ParsedEntry[]; reply: string; messageId: string | null } = await res.json();
      setHeard({ text, source, reply: data.reply, messageId: data.messageId });
      setEntries(data.entries);
      setEditing(null);
      setPhase("review");
    } catch (e) {
      setPhase("idle");
      setError(
        e instanceof Error && e.message === "rate"
          ? "এখন অনেক অনুরোধ আসছে। একটু পরে আবার বলুন।"
          : "বুঝতে পারিনি, নেটওয়ার্কে সমস্যা হতে পারে। আবার চেষ্টা করুন।",
      );
    }
  }

  function start() {
    const Ctor = getSpeechCtor();
    if (!Ctor || phase === "listening") return;
    // Starting over from the review screen drops what was heard before.
    if (heard?.messageId && phase === "review") void cancelChatMessage(heard.messageId).catch(() => {});
    reset();
    setError("");
    setWriting(false);

    const rec = new Ctor();
    rec.lang = VOICE_LANG;
    rec.interimResults = true;
    rec.continuous = false;

    let text = "";
    let failed = false;
    rec.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      text = t.trim();
      setLiveText(text);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      failed = true;
      setError(VOICE_ERRORS[e.error] ?? "ভয়েস কাজ করেনি। আবার চেষ্টা করুন।");
    };
    rec.onend = () => {
      recRef.current = null;
      if (!failed && text) void understand(text, "voice");
      else setPhase("idle");
    };

    recRef.current = rec;
    setPhase("listening");
    try {
      rec.start();
    } catch {
      setPhase("idle");
      setError("ভয়েস শুরু করা যায়নি। আবার চেষ্টা করুন।");
    }
  }

  function stop() {
    recRef.current?.stop();
  }

  function cancelListening() {
    const rec = recRef.current;
    if (!rec) return;
    rec.onend = () => {
      recRef.current = null;
      reset();
    };
    rec.abort();
  }

  function discard() {
    if (heard?.messageId) void cancelChatMessage(heard.messageId).catch(() => {});
    reset();
  }

  async function save() {
    if (!heard || entries.length === 0) return;
    setPhase("saving");
    setError("");
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries,
          rawText: heard.text,
          source: heard.source,
          messageId: heard.messageId,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSavedCount(entries.length);
      setPhase("done");
      router.refresh();
    } catch {
      setPhase("review");
      setError("সেভ করা যায়নি। আবার চাপুন।");
    }
  }

  function update(i: number, next: ParsedEntry) {
    setEntries((all) => all.map((e, j) => (j === i ? next : e)));
  }

  function remove(i: number) {
    setEntries((all) => all.filter((_, j) => j !== i));
    setEditing(null);
  }

  const total = entries.reduce((s, e) => s + (e.type === "expense" ? e.amount : 0), 0);

  // ---------- review / saving ----------
  if ((phase === "review" || phase === "saving") && heard) {
    const saving = phase === "saving";
    return (
      <div className="flex min-h-full flex-col gap-3 px-4 pb-4 pt-5">
        <p className="px-1 text-sm text-muted">{heard.source === "voice" ? "আপনি বললেন" : "আপনি লিখলেন"}</p>
        <p className="max-w-[85%] self-end rounded-[18px] rounded-br-md bg-[#d4f0dd] px-4 py-2.5 text-[16px] leading-relaxed">
          “{heard.text}”
        </p>

        {entries.length > 0 ? (
          <>
            <div className="mt-1 px-1">
              <h1 className="text-[22px] font-bold leading-tight">ঠিক আছে তো?</h1>
              <p className="text-sm text-muted">
                {bn(entries.length)}টি হিসাব পেয়েছি। ভুল থাকলে কলম চেপে ঠিক করুন।
              </p>
            </div>

            <ul className="rounded-3xl border border-line bg-card px-3">
              {entries.map((e, i) => (
                <li key={i} className="border-b border-line last:border-b-0">
                  {editing === i ? (
                    <EntryEditor
                      entry={e}
                      onDone={(next) => {
                        update(i, next);
                        setEditing(null);
                      }}
                      onRemove={() => remove(i)}
                    />
                  ) : (
                    <div className="flex items-center gap-3 py-2.5">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{ background: `${colorOf(e)}22` }}
                      >
                        <span className="h-3 w-3 rounded" style={{ background: colorOf(e) }} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{title(e)}</p>
                        <p className="truncate text-xs text-muted">
                          {TYPE_LABEL[e.type]}
                          {e.note ? ` · ${e.note}` : ""}
                        </p>
                      </div>
                      <span className={`shrink-0 text-[17px] font-bold ${e.type === "income" ? "text-brand" : ""}`}>
                        ৳ {bn(e.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditing(i)}
                        disabled={saving}
                        aria-label={`${title(e)} বদলান`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line text-muted disabled:opacity-50"
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M4 20h4L19 9l-4-4L4 16z" />
                        </svg>
                      </button>
                    </div>
                  )}
                </li>
              ))}
              {total > 0 && entries.length > 1 && (
                <li className="flex justify-between border-t border-line py-2.5 text-[15px]">
                  <span className="text-muted">মোট খরচ</span>
                  <span className="font-bold">৳ {bn(total)}</span>
                </li>
              )}
            </ul>
          </>
        ) : (
          <p className="rounded-3xl border border-line bg-card px-4 py-4 text-[15px]">
            {heard.reply || "কোনো হিসাব খুঁজে পাইনি। টাকার অঙ্কসহ আবার বলুন।"}
          </p>
        )}

        {error && (
          <p role="alert" className="text-center text-sm font-semibold text-[#c2432b]">
            {error}
          </p>
        )}

        <div className="flex-1" />

        {entries.length > 0 && (
          <button
            type="button"
            onClick={save}
            disabled={saving || editing !== null}
            className="min-h-14 rounded-full bg-brand text-[17px] font-bold text-white disabled:opacity-60"
          >
            {saving ? "সেভ হচ্ছে…" : `সেভ করুন (${bn(entries.length)}টি)`}
          </button>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={start}
            disabled={saving || !supported}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-line bg-card font-semibold disabled:opacity-50"
          >
            <MicIcon size={18} />
            আবার বলুন
          </button>
          <button
            type="button"
            onClick={discard}
            disabled={saving}
            className="min-h-12 rounded-full border border-line bg-card font-semibold disabled:opacity-50"
          >
            বাতিল
          </button>
        </div>
      </div>
    );
  }

  // ---------- idle / listening / thinking / done ----------
  const listening = phase === "listening";
  const thinking = phase === "thinking";

  return (
    <div className="flex min-h-full flex-col px-4 pb-4 pt-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted">{dateLabel}</p>
        <Link
          href="/entries"
          className="rounded-full bg-[#e9f5ee] px-3 py-1.5 text-[13px] font-semibold text-[#0d6446]"
        >
          আজ খরচ ৳ {bn(todayExpense)}
        </Link>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-5 py-6 text-center" aria-live="polite">
        {phase === "done" ? (
          <>
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#e9f5ee] text-brand">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12l5 5 9-10" />
              </svg>
            </span>
            <div>
              <h1 className="text-[22px] font-bold">{bn(savedCount)}টি হিসাব সেভ হয়েছে</h1>
              <Link href="/entries" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand">
                এন্ট্রিতে দেখুন
              </Link>
            </div>
          </>
        ) : listening ? (
          <div className="min-h-[4.5rem] max-w-xs">
            <p className="text-sm text-muted">শুনছি… বলুন</p>
            <p className="text-xl font-semibold leading-snug">{liveText ? `“${liveText}”` : "…"}</p>
          </div>
        ) : thinking ? (
          <div className="min-h-[4.5rem] max-w-xs">
            <p className="text-sm text-muted">বুঝে নিচ্ছি…</p>
            <p className="text-xl font-semibold leading-snug">{liveText ? `“${liveText}”` : ""}</p>
          </div>
        ) : (
          <h1 className="text-[26px] font-bold leading-tight">
            কী খরচ করলেন?
            <br />
            বলুন, আমি লিখে রাখব
          </h1>
        )}

        <div className="flex h-56 w-56 items-center justify-center rounded-full bg-[#e3f1e8]">
          <div className="flex h-44 w-44 items-center justify-center rounded-full bg-[#c6e5d2]">
            <button
              type="button"
              onClick={listening ? stop : start}
              disabled={!supported || thinking}
              aria-label={listening ? "থামান" : "বলা শুরু করুন"}
              className="relative flex h-32 w-32 items-center justify-center rounded-full bg-brand text-white shadow-[0_8px_24px_rgba(18,128,90,0.35)] transition active:scale-95 disabled:opacity-60"
            >
              {listening && <span className="absolute inset-0 animate-ping rounded-full bg-brand opacity-30" />}
              {thinking ? (
                <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/40 border-t-white" aria-hidden="true" />
              ) : listening ? (
                <svg width="44" height="44" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="relative">
                  <rect x="7" y="7" width="10" height="10" rx="2" />
                </svg>
              ) : (
                <MicIcon size={56} stroke={1.8} />
              )}
            </button>
          </div>
        </div>

        {listening ? (
          <div className="flex h-7 items-end gap-1" aria-hidden="true">
            {BARS.map((h, i) => (
              <span
                key={i}
                className="w-1.5 animate-pulse rounded-full bg-brand"
                style={{ height: h, animationDelay: `${i * 120}ms` }}
              />
            ))}
          </div>
        ) : error ? (
          <p role="alert" className="text-sm font-semibold text-[#c2432b]">
            {error}
          </p>
        ) : !supported ? (
          <p className="text-sm text-muted">এই ব্রাউজারে ভয়েস চলে না। Chrome ব্যবহার করুন, অথবা লিখে দিন।</p>
        ) : (
          <p className="text-[15px] text-muted">
            {thinking ? "একটু অপেক্ষা করুন" : phase === "done" ? "আরেকটা বলতে মাইকে চাপুন" : "চাপ দিয়ে বলুন · শেষ হলে আবার চাপুন"}
          </p>
        )}
      </div>

      {listening ? (
        <button
          type="button"
          onClick={cancelListening}
          className="mx-auto min-h-11 rounded-full border border-line bg-card px-6 font-semibold"
        >
          বাতিল
        </button>
      ) : writing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) {
              setLiveText(draft.trim());
              void understand(draft.trim(), "text");
              setDraft("");
            }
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
            disabled={!draft.trim() || thinking}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white disabled:opacity-50"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setWriting(false)}
            aria-label="লেখা বন্ধ করুন"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-muted"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </form>
      ) : (
        <>
          {phase !== "done" && (
            <div className="mb-2">
              <p className="mb-2 text-center text-[13px] text-muted">এভাবে বলতে পারেন</p>
              <ul className="flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((x) => (
                  <li key={x} className="rounded-full border border-line bg-card px-3.5 py-2 text-sm">
                    “{x}”
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="button"
            onClick={() => setWriting(true)}
            disabled={thinking}
            className="mx-auto flex min-h-11 items-center gap-1.5 px-4 text-[15px] font-semibold text-brand disabled:opacity-50"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <rect x="2" y="6" width="20" height="12" rx="2" />
              <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
            </svg>
            লিখে দিন
          </button>
        </>
      )}
    </div>
  );
}

function MicIcon({ size, stroke = 2 }: { size: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="relative">
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0014 0M12 18v3" />
    </svg>
  );
}

/** Inline editor for one parsed entry on the review screen. */
function EntryEditor({
  entry,
  onDone,
  onRemove,
}: {
  entry: ParsedEntry;
  onDone: (next: ParsedEntry) => void;
  onRemove: () => void;
}) {
  const [type, setType] = useState<EntryType>(entry.type);
  const [amountText, setAmountText] = useState(String(entry.amount));
  const [category, setCategory] = useState(entry.category);
  const [person, setPerson] = useState(entry.person ?? "");
  const [note, setNote] = useState(entry.note);

  const amount = parseAmountInput(amountText);
  const amountOk = amount !== null && Number.isFinite(amount) && amount > 0 && amount < 1e9;
  const list: readonly string[] =
    type === "expense" ? EXPENSE_CATEGORIES : type === "income" ? INCOME_CATEGORIES : [];
  // Keep a category the parser chose even if it is not one of the usual ones.
  const options = list.includes(category) ? list : [category, ...list];

  function changeType(t: EntryType) {
    setType(t);
    if (isDebt(t)) setCategory("ধার");
    else {
      const list: readonly string[] = t === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
      if (!list.includes(category)) setCategory(list[0]);
    }
  }

  const field = "h-11 w-full rounded-xl border border-line bg-background px-3 outline-none focus:border-brand";

  return (
    <div className="flex flex-col gap-2 py-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          ধরন
          <select value={type} onChange={(e) => changeType(e.target.value as EntryType)} className={`${field} mt-1 text-[15px] text-foreground`}>
            {(Object.keys(TYPE_LABEL) as EntryType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          টাকা
          <input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-invalid={!amountOk}
            className={`${field} mt-1 text-[15px] font-semibold text-foreground ${amountOk ? "" : "border-[#c2432b]"}`}
          />
        </label>
      </div>
      {isDebt(type) ? (
        <label className="text-xs text-muted">
          কার সাথে
          <input value={person} onChange={(e) => setPerson(e.target.value)} maxLength={60} className={`${field} mt-1 text-[15px] text-foreground`} />
        </label>
      ) : (
        <label className="text-xs text-muted">
          ক্যাটাগরি
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} mt-1 text-[15px] text-foreground`}>
            {options.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="text-xs text-muted">
        নোট
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} className={`${field} mt-1 text-[15px] text-foreground`} />
      </label>
      <div className="mt-1 flex items-center justify-between">
        <button type="button" onClick={onRemove} className="min-h-11 rounded-full px-3 text-sm font-semibold text-[#c2432b]">
          এটা বাদ দিন
        </button>
        <button
          type="button"
          disabled={!amountOk}
          onClick={() =>
            onDone({
              ...entry,
              type,
              amount: amount as number,
              category: isDebt(type) ? "ধার" : category,
              person: isDebt(type) ? person.trim() || null : null,
              note: note.trim(),
            })
          }
          className="min-h-11 rounded-full bg-brand px-5 text-sm font-semibold text-white disabled:opacity-50"
        >
          ঠিক আছে
        </button>
      </div>
    </div>
  );
}
