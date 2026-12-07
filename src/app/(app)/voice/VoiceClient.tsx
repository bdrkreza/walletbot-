"use client";

import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiControls, AiScreen, Wave } from "@/components/AiScreen";
import { useAppUI } from "@/components/AppUI";
import type { Catalog } from "@/lib/categories";
import { useCatalog } from "@/components/CatalogProvider";
import { parseAmountInput } from "@/lib/budget";
import type { EntryType, ParsedEntry } from "@/lib/parse";
import type { TxRow } from "@/lib/queries";
import { useSpeech } from "@/lib/useSpeech";
import { WALLETS, walletMeta, type WalletId } from "@/lib/wallets";
import { cancelChatMessage } from "../chat-actions";
import { undoSaved } from "../entry-actions";

const bn = (n: number) => n.toLocaleString("bn-BD");
const bnTaka = (n: number) => `৳ ${Math.round(Math.abs(n)).toLocaleString("bn-BD")}`;

const TYPE_LABEL: Record<EntryType, string> = {
  expense: "খরচ",
  income: "আয়",
  debt_lent: "ধার দিয়েছি",
  debt_borrowed: "ধার নিয়েছি",
};

const isDebt = (t: EntryType) => t === "debt_lent" || t === "debt_borrowed";
const title = (e: ParsedEntry) => (isDebt(e.type) ? e.person?.trim() || "অজানা" : e.category);
const colorOf = (e: ParsedEntry, catalog: Catalog) =>
  isDebt(e.type) ? (e.type === "debt_lent" ? "#12805a" : "#c2432b") : catalog.colorFor(e.category);

type Phase = "idle" | "thinking" | "review" | "saving" | "done";

interface Heard {
  text: string;
  source: "voice" | "text";
  reply: string;
  messageId: string | null;
}

interface SavedIds {
  transactions: string[];
  debts: string[];
}

export default function VoiceClient({ dateLine, todayRows }: { dateLine: string; todayRows: TxRow[] }) {
  const router = useRouter();
  const catalog = useCatalog();
  const { openEntry, toast } = useAppUI();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [heard, setHeard] = useState<Heard | null>(null);
  const [entries, setEntries] = useState<ParsedEntry[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ count: number; ids: SavedIds } | null>(null);
  const [undoing, setUndoing] = useState(false);
  const speech = useSpeech((text) => void understand(text, "voice"));

  const todayTotal = todayRows.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0);

  function dropReview() {
    if (heard?.messageId && phase === "review") void cancelChatMessage(heard.messageId).catch(() => {});
    setHeard(null);
    setEntries([]);
    setEditing(null);
  }

  async function understand(text: string, source: Heard["source"]) {
    setPhase("thinking");
    setError("");
    setSaved(null);
    setHeard({ text, source, reply: "", messageId: null });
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
      setPhase(data.entries.length > 0 ? "review" : "idle");
      if (data.entries.length === 0) setError(data.reply || "কোনো হিসাব খুঁজে পাইনি। টাকার অঙ্কসহ আবার বলুন।");
    } catch (e) {
      setPhase("idle");
      setError(
        e instanceof Error && e.message === "rate"
          ? "এখন অনেক অনুরোধ আসছে। একটু পরে আবার বলুন।"
          : "বুঝতে পারিনি, নেটওয়ার্কে সমস্যা হতে পারে। আবার চেষ্টা করুন।",
      );
    }
  }

  function startMic() {
    if (phase === "thinking" || phase === "saving") return;
    dropReview();
    setPhase("idle");
    setError("");
    setSaved(null);
    speech.start();
  }

  async function save() {
    if (!heard || entries.length === 0) return;
    setPhase("saving");
    setError("");
    try {
      const res = await fetch("/api/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries, rawText: heard.text, source: heard.source, messageId: heard.messageId }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: { saved: number; ids?: SavedIds } = await res.json();
      setSaved({ count: data.saved, ids: data.ids ?? { transactions: [], debts: [] } });
      setHeard(null);
      setEntries([]);
      setPhase("done");
      router.refresh();
    } catch {
      setPhase("review");
      setError("সেভ করা যায়নি। আবার চাপুন।");
    }
  }

  async function undo() {
    if (!saved) return;
    setUndoing(true);
    const res = await undoSaved(saved.ids);
    setUndoing(false);
    toast(res.message);
    if (res.ok) {
      setSaved(null);
      setPhase("idle");
    }
  }

  const reviewing = phase === "review" || phase === "saving";

  // What the dark speech bubble says.
  let label = "AI সহকারী";
  let text = "মাইক চেপে ধরে বলুন — “দুপুরে ভাত একশো বিশ টাকা”";
  if (speech.listening) {
    label = "শুনছি… বাংলায় বলুন";
    text = speech.interim ? `“${speech.interim}”` : "…";
  } else if (phase === "thinking") {
    label = "বুঝছি…";
    text = heard ? `“${heard.text}”` : "";
  } else if (speech.error || error) {
    label = speech.error ? "ভয়েস" : "AI সহকারী";
    text = speech.error || error;
  } else if (phase === "done" && saved) {
    text = `ঠিক আছে, ${bn(saved.count)}টি হিসাব সেভ করেছি।`;
  }

  return (
    <AiScreen
      dateLine={dateLine}
      title="আজকের হিসাব"
      listening={speech.listening}
      controls={
        <AiControls
          listening={speech.listening}
          supported={speech.supported}
          disabled={phase === "thinking" || phase === "saving"}
          onMicStart={startMic}
          onMicStop={speech.stop}
          onSend={(t) => {
            dropReview();
            void understand(t, "text");
          }}
          side={{ label: "ফর্মে যোগ", icon: Plus, onClick: () => openEntry() }}
          onWrite={() => router.push("/chat")}
        />
      }
    >
      <div className="flex min-h-0 flex-1 flex-col px-4">
        {reviewing && heard ? (
          <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-2">
            <p className="max-w-[85%] self-end rounded-[18px] rounded-br-md bg-[#d4f0dd] px-4 py-2.5 text-[15px] leading-relaxed">
              “{heard.text}”
            </p>
            <div className="px-1">
              <h3 className="text-lg font-bold leading-tight">ঠিক আছে তো?</h3>
              <p className="text-[13px] text-[#5B6B63]">{bn(entries.length)}টি হিসাব পেয়েছি। ভুল থাকলে কলম চেপে ঠিক করুন।</p>
            </div>
            <ul className="rounded-[22px] border border-[#DDE3DB] bg-white px-4">
              {entries.map((e, i) => (
                <li key={i} className="border-b border-[#E6EAE4] last:border-b-0">
                  {editing === i ? (
                    <EntryEditor
                      entry={e}
                      onDone={(next) => {
                        setEntries((all) => all.map((x, j) => (j === i ? next : x)));
                        setEditing(null);
                      }}
                      onRemove={() => {
                        setEntries((all) => all.filter((_, j) => j !== i));
                        setEditing(null);
                      }}
                    />
                  ) : (
                    <div className="flex items-center gap-3 py-3">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(e, catalog) }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold leading-tight">{title(e)}</p>
                        <p className="truncate text-[12px] text-[#5B6B63]">
                          {TYPE_LABEL[e.type]}
                          {e.note ? ` · ${e.note}` : ""}
                          {!isDebt(e.type) ? ` · ${walletMeta(e.wallet).label}` : ""}
                        </p>
                      </div>
                      <b className={`whitespace-nowrap text-[15px] ${e.type === "income" || e.type === "debt_lent" ? "text-[#12805A]" : "text-[#B42318]"}`}>
                        {bnTaka(e.amount)}
                      </b>
                      <button
                        type="button"
                        onClick={() => setEditing(i)}
                        disabled={phase === "saving"}
                        aria-label={`${title(e)} বদলান`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#DDE3DB] text-[#5B6B63] disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {error && (
              <p role="alert" className="text-center text-sm font-semibold text-[#B42318]">
                {error}
              </p>
            )}
            <div className="mt-auto grid grid-cols-[1fr_1.6fr] gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  dropReview();
                  setPhase("idle");
                }}
                disabled={phase === "saving"}
                className="min-h-12 rounded-full border border-[#DDE3DB] bg-white font-semibold disabled:opacity-50"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={save}
                disabled={phase === "saving" || editing !== null || entries.length === 0}
                className="min-h-12 rounded-full bg-[#12805A] font-bold text-white disabled:opacity-60"
              >
                {phase === "saving" ? "সেভ হচ্ছে…" : `সেভ করুন (${bn(entries.length)}টি)`}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="no-scrollbar max-h-[46%] shrink-0 overflow-y-auto rounded-[22px] border border-[#DDE3DB] bg-white px-4">
              {todayRows.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-[15px] font-semibold">আজ এখনো কোনো হিসাব নেই</p>
                  <p className="mt-0.5 text-[13px] text-[#5B6B63]">নিচের মাইক চেপে ধরে খরচটা বলুন</p>
                </div>
              ) : (
                todayRows.map((r, i) => {
                  const name = r.category?.name ?? "অন্যান্য";
                  const inc = r.kind === "income";
                  const sub = [r.note && r.note !== name ? r.note : "", walletMeta(r.wallet).label].filter(Boolean).join(" · ");
                  return (
                    <div key={r.id} className={`flex items-center gap-3 py-3.5 ${i ? "border-t border-[#E6EAE4]" : ""}`}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: catalog.colorFor(name) }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[16px] font-semibold leading-tight">{catalog.styleFor(name).short}</p>
                        <p className="truncate text-[13px] text-[#5B6B63]">{sub}</p>
                      </div>
                      <b className={`whitespace-nowrap text-[16px] font-bold ${inc ? "text-[#12805A]" : "text-[#B42318]"}`}>
                        {inc ? "+" : "−"} {bnTaka(r.amount)}
                      </b>
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex items-center justify-between px-1 pt-3 text-[15px]">
              <span className="text-[#5B6B63]">আজ মোট খরচ</span>
              <b className="font-bold">{bnTaka(todayTotal)}</b>
            </div>
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 py-3">
              <div className="max-w-[86%] rounded-[18px] bg-[#1F2A26] px-5 py-3 text-center text-white" aria-live="polite">
                <p className="text-[12px] leading-tight text-white/75">{label}</p>
                <p className="mt-1 break-words text-[16px] font-semibold leading-snug">{text}</p>
                {phase === "done" && saved && !speech.listening && (
                  <button
                    type="button"
                    onClick={undo}
                    disabled={undoing}
                    className="mt-2 min-h-8 text-[12px] font-bold text-[#7FD8B4] underline underline-offset-2 disabled:opacity-60"
                  >
                    {undoing ? "ফেরাচ্ছি…" : "ফিরিয়ে নিন"}
                  </button>
                )}
              </div>
              <Wave />
            </div>
          </>
        )}
      </div>
    </AiScreen>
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
  const catalog = useCatalog();
  const [type, setType] = useState<EntryType>(entry.type);
  const [amountText, setAmountText] = useState(String(entry.amount));
  const [category, setCategory] = useState(entry.category);
  const [person, setPerson] = useState(entry.person ?? "");
  const [note, setNote] = useState(entry.note);
  const [wallet, setWallet] = useState<WalletId>(entry.wallet ?? "cash");

  const amount = parseAmountInput(amountText);
  const amountOk = amount !== null && Number.isFinite(amount) && amount > 0 && amount < 1e9;
  const list: readonly string[] =
    type === "expense" || type === "income" ? catalog.names(type) : [];
  // Keep a category the parser chose even if it is not one of the usual ones.
  const options = list.includes(category) ? list : [category, ...list];

  function changeType(t: EntryType) {
    setType(t);
    if (isDebt(t)) setCategory("ধার");
    else {
      const list = catalog.names(t);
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
        <div className="grid grid-cols-2 gap-2">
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
          <label className="text-xs text-muted">
            ওয়ালেট
            <select value={wallet} onChange={(e) => setWallet(e.target.value as WalletId)} className={`${field} mt-1 text-[15px] text-foreground`}>
              {WALLETS.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </label>
        </div>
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
              subcategory: !isDebt(type) && category === entry.category ? (entry.subcategory ?? null) : null,
              person: isDebt(type) ? person.trim() || null : null,
              note: note.trim(),
              wallet: isDebt(type) ? "cash" : wallet,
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
