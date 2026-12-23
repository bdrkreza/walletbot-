"use client";

import { useHoldUpdate } from "@/lib/update-hold";
import { tagForTrip } from "@/lib/running-trip";
import { Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AiControls, AiScreen, Wave } from "@/components/AiScreen";
import { useAppUI } from "@/components/AppUI";
import { nameIn, type Catalog } from "@/lib/categories";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { bn as num } from "@/lib/format";
import { quantityLine } from "@/lib/prices";
import type { Lang, T } from "@/lib/i18n";
import { parseAmountInput } from "@/lib/budget";
import { ENTRY_TYPES, type EntryType } from "@/lib/entry-types";
import type { ParsedEntry } from "@/lib/parse";
import type { TxRow } from "@/lib/queries";
import { useIsOffline } from "@/lib/use-offline";
import { useSpeech } from "@/lib/useSpeech";
import { WALLETS, walletLabel, walletMeta, type WalletId } from "@/lib/wallets";
import { cancelChatMessage } from "../chat-actions";
import { undoSaved, type SettledStep } from "../entry-actions";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";

const bnTaka = (n: number, lang: Lang) => `৳ ${num(Math.round(Math.abs(n)), lang)}`;

const TYPE_LABEL = (t: T): Record<EntryType, string> => ({
  expense: t("খরচ", "Expense"),
  income: t("আয়", "Income"),
  debt_lent: t("ধার দিয়েছি", "Lent"),
  debt_borrowed: t("ধার নিয়েছি", "Borrowed"),
  debt_back: t("ফেরত পেলাম", "Got back"),
  debt_repaid: t("শোধ করলাম", "Paid back"),
});

const isDebt = (t: EntryType) => t === "debt_lent" || t === "debt_borrowed" || t === "debt_back" || t === "debt_repaid";
/** Money coming to the user: shown green. */
const isIn = (t: EntryType) => t === "income" || t === "debt_lent" || t === "debt_back";
const title = (e: ParsedEntry, t: T, lang: Lang) =>
  isDebt(e.type) ? e.person?.trim() || t("অজানা", "Unknown") : nameIn(e.category, lang);
const colorOf = (e: ParsedEntry, catalog: Catalog) =>
  isDebt(e.type) ? (isIn(e.type) ? "#12805a" : "#c2432b") : catalog.colorFor(e.category);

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
  /** Dues money paid back settled, opened again by "ফেরান". */
  settled?: SettledStep[];
}

function VoiceView({ dateLine, todayRows }: { dateLine: string; todayRows: TxRow[] }) {
  const router = useRouter();
  const catalog = useCatalog();
  const t = useT();
  const lang = useLang();
  const { openEntry, toast } = useAppUI();
  const [phase, setPhase] = useState<Phase>("idle");
  // Listening, waiting for the AI or with cards to confirm: a new version waits (components/SilentUpdate).
  useHoldUpdate(phase !== "idle" && phase !== "done");
  const [error, setError] = useState("");
  const [heard, setHeard] = useState<Heard | null>(null);
  const [entries, setEntries] = useState<ParsedEntry[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ count: number; ids: SavedIds } | null>(null);
  const [undoing, setUndoing] = useState(false);
  const speech = useSpeech((text) => void understand(text, "voice"));
  const offline = useIsOffline();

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
      if (data.entries.length === 0) setError(data.reply || t("কোনো হিসাব খুঁজে পাইনি। টাকার অঙ্কসহ আবার বলুন।", "Couldn't find an entry. Try again with the amount."));
    } catch (e) {
      setPhase("idle");
      setError(
        e instanceof Error && e.message === "rate"
          ? t("এখন অনেক অনুরোধ আসছে। একটু পরে আবার বলুন।", "Too many requests right now. Try again in a bit.")
          : t("বুঝতে পারিনি, নেটওয়ার্কে সমস্যা হতে পারে। আবার চেষ্টা করুন।", "Couldn't understand that. It may be the network. Please try again."),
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
        body: JSON.stringify({ entries: tagForTrip(entries), rawText: heard.text, source: heard.source, messageId: heard.messageId }),
      });
      if (res.status === 422) {
        // Turned away for what it holds (money paid back by someone with no open due): said as it is.
        const why: { message?: string } = await res.json().catch(() => ({}));
        setPhase("review");
        setError(why.message || t("সেভ করা যায়নি।", "Couldn't save."));
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const data: { saved: number; ids?: SavedIds; warnings?: string[] } = await res.json();
      if (data.warnings?.length) toast(`⚠ ${data.warnings.join(" · ")}`);
      setSaved({ count: data.saved, ids: data.ids ?? { transactions: [], debts: [] } });
      setHeard(null);
      setEntries([]);
      setPhase("done");
      router.refresh();
    } catch {
      setPhase("review");
      setError(t("সেভ করা যায়নি। আবার চাপুন।", "Couldn't save. Tap again."));
    }
  }

  async function undo() {
    if (!saved) return;
    setUndoing(true);
    let res;
    try {
      res = await undoSaved(saved.ids);
    } catch {
      res = { ok: false, message: t("নেট সংযোগ নেই, ফেরানো যায়নি। আবার চেষ্টা করুন।", "No connection, couldn't undo. Please try again.") };
    } finally {
      setUndoing(false);
    }
    toast(res.message);
    if (res.ok) {
      setSaved(null);
      setPhase("idle");
    }
  }

  const reviewing = phase === "review" || phase === "saving";

  // What the dark speech bubble says.
  let label = t("AI সহকারী", "AI assistant");
  let text = t("মাইক চেপে ধরে বলুন — “দুপুরে ভাত একশো বিশ টাকা”", "Hold the mic and say: “Lunch 120”");
  if (speech.listening) {
    label = t("শুনছি… বাংলায় বলুন", "Listening… go ahead");
    text = speech.interim ? `“${speech.interim}”` : "…";
  } else if (phase === "thinking") {
    label = t("বুঝছি…", "Thinking…");
    text = heard ? `“${heard.text}”` : "";
  } else if (speech.error || error) {
    label = speech.error ? t("ভয়েস", "Voice") : t("AI সহকারী", "AI assistant");
    text = speech.error || error;
  } else if (phase === "done" && saved) {
    text = t(
      `ঠিক আছে, ${num(saved.count, lang)}টি হিসাব সেভ করেছি।`,
      saved.count === 1 ? "Done, saved 1 entry." : `Done, saved ${saved.count} entries.`,
    );
  }

  return (
    <AiScreen
      dateLine={dateLine}
      title={t("আজকের হিসাব", "Today's entries")}
      listening={speech.listening}
      controls={
        <AiControls
          listening={speech.listening}
          supported={speech.supported}
          // Offline: mic and send wait for the connection; "Add with form" still works.
          disabled={phase === "thinking" || phase === "saving" || offline}
          onMicStart={startMic}
          onMicStop={speech.stop}
          onSend={(typed) => {
            dropReview();
            void understand(typed, "text");
          }}
          side={{ label: t("ফর্মে যোগ", "Add with form"), icon: Plus, onClick: () => openEntry() }}
          onWrite={() => router.push("/chat?write=1")}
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
              <h3 className="text-lg font-bold leading-tight">{t("ঠিক আছে তো?", "Look right?")}</h3>
              <p className="text-[13px] text-[#5B6B63]">
                {t(
                  `${num(entries.length, lang)}টি হিসাব পেয়েছি। ভুল থাকলে কলম চেপে ঠিক করুন।`,
                  `Found ${entries.length} ${entries.length === 1 ? "entry" : "entries"}. Tap the pen to fix anything wrong.`,
                )}
              </p>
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
                        <p className="truncate text-[15px] font-semibold leading-tight">{title(e, t, lang)}</p>
                        <p className="truncate text-[12px] text-[#5B6B63]">
                          {TYPE_LABEL(t)[e.type]}
                          {e.note ? ` · ${e.note}` : ""}
                          {e.shop ? ` · ${e.shop}` : ""}
                          {(() => {
                            const q = quantityLine(e, t, (n) => num(n, lang), (n) => `৳ ${num(n, lang)}`);
                            return q ? ` · ${q}` : "";
                          })()}
                          {e.wallet ? ` · ${walletLabel(walletMeta(e.wallet), lang)}` : isDebt(e.type) ? ` · ${t("ওয়ালেটে নয়", "No wallet")}` : ""}
                        </p>
                      </div>
                      <b className={`whitespace-nowrap text-[15px] ${isIn(e.type) ? "text-[#12805A]" : "text-[#B42318]"}`}>
                        {bnTaka(e.amount, lang)}
                      </b>
                      <button
                        type="button"
                        onClick={() => setEditing(i)}
                        disabled={phase === "saving"}
                        aria-label={t(`${title(e, t, lang)} বদলান`, `Edit ${title(e, t, lang)}`)}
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
                {t("বাতিল", "Cancel")}
              </button>
              <button
                type="button"
                onClick={save}
                disabled={phase === "saving" || editing !== null || entries.length === 0}
                className="min-h-12 rounded-full bg-[#12805A] font-bold text-white disabled:opacity-60"
              >
                {phase === "saving"
                  ? t("সেভ হচ্ছে…", "Saving…")
                  : t(`সেভ করুন (${num(entries.length, lang)}টি)`, `Save (${entries.length})`)}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="no-scrollbar max-h-[46%] shrink-0 overflow-y-auto rounded-[22px] border border-[#DDE3DB] bg-white px-4">
              {todayRows.length === 0 ? (
                <div className="py-6 text-center">
                  <p className="text-[15px] font-semibold">{t("আজ এখনো কোনো হিসাব নেই", "No entries yet today")}</p>
                  <p className="mt-0.5 text-[13px] text-[#5B6B63]">
                    {t("নিচের মাইক চেপে ধরে খরচটা বলুন", "Hold the mic below and say what you spent")}
                  </p>
                </div>
              ) : (
                todayRows.map((r, i) => {
                  const name = r.category?.name ?? "অন্যান্য";
                  const inc = r.kind === "income";
                  const sub = [r.note && r.note !== name ? r.note : "", walletLabel(walletMeta(r.wallet), lang)].filter(Boolean).join(" · ");
                  return (
                    <div key={r.id} className={`flex items-center gap-3 py-3.5 ${i ? "border-t border-[#E6EAE4]" : ""}`}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: catalog.colorFor(name) }} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[16px] font-semibold leading-tight">{nameIn(catalog.styleFor(name).short, lang)}</p>
                        <p className="truncate text-[13px] text-[#5B6B63]">{sub}</p>
                      </div>
                      <b className={`whitespace-nowrap text-[16px] font-bold ${inc ? "text-[#12805A]" : "text-[#B42318]"}`}>
                        {inc ? "+" : "−"} {bnTaka(r.amount, lang)}
                      </b>
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex items-center justify-between px-1 pt-3 text-[15px]">
              <span className="text-[#5B6B63]">{t("আজ মোট খরচ", "Spent today")}</span>
              <b className="font-bold">{bnTaka(todayTotal, lang)}</b>
            </div>
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 py-3">
              <div className="max-w-[86%] rounded-[18px] bg-[#1F2A26] px-5 py-3 text-center text-white" aria-live="polite">
                <p className="text-[12px] leading-tight text-white/75">{label}</p>
                <p className="mt-1 wrap-break-word text-[16px] font-semibold leading-snug">{text}</p>
                {phase === "done" && saved && !speech.listening && (
                  <button
                    type="button"
                    onClick={undo}
                    disabled={undoing}
                    className="mt-2 min-h-8 text-[12px] font-bold text-[#7FD8B4] underline underline-offset-2 disabled:opacity-60"
                  >
                    {undoing ? t("ফেরাচ্ছি…", "Undoing…") : t("ফিরিয়ে নিন", "Undo")}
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
  const t = useT();
  const lang = useLang();
  const [type, setType] = useState<EntryType>(entry.type);
  const [amountText, setAmountText] = useState(String(entry.amount));
  const [category, setCategory] = useState(entry.category);
  const [person, setPerson] = useState(entry.person ?? "");
  const [note, setNote] = useState(entry.note);
  // "" is "No wallet", which only a due may have.
  const [wallet, setWallet] = useState<WalletId | "">(entry.wallet ?? (isDebt(entry.type) ? "" : "cash"));

  const amount = parseAmountInput(amountText);
  const amountOk = amount !== null && Number.isFinite(amount) && amount >= 0.005 && amount < 1e9;
  const list: readonly string[] =
    type === "expense" || type === "income" ? catalog.names(type) : [];
  // Keep a category the parser chose even if it is not one of the usual ones.
  const options = list.includes(category) ? list : [category, ...list];

  function changeType(next: EntryType) {
    setType(next);
    if (isDebt(next)) setCategory("ধার");
    else if (next === "expense" || next === "income") {
      const list = catalog.names(next);
      if (!list.includes(category)) setCategory(list[0]);
    }
  }

  const field = "h-11 w-full rounded-xl border border-line bg-background px-3 outline-none focus:border-brand";

  return (
    <div className="flex flex-col gap-2 py-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          {t("ধরন", "Type")}
          <select value={type} onChange={(e) => changeType(e.target.value as EntryType)} className={`${field} mt-1 text-[15px] text-foreground`}>
            {ENTRY_TYPES.map((k) => (
              <option key={k} value={k}>
                {TYPE_LABEL(t)[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          {t("টাকা", "Amount")}
          <input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="0"
            aria-invalid={!amountOk}
            className={`${field} mt-1 text-[15px] font-semibold text-foreground ${amountOk ? "" : "border-[#c2432b]"}`}
          />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {isDebt(type) ? (
          <label className="text-xs text-muted">
            {t("কার সাথে", "With whom")}
            <input value={person} onChange={(e) => setPerson(e.target.value)} maxLength={60} placeholder={t("যেমন: তানভীর হাসান", "e.g. Tanvir Hasan")} className={`${field} mt-1 text-[15px] text-foreground`} />
          </label>
        ) : (
          <label className="text-xs text-muted">
            {t("ক্যাটাগরি", "Category")}
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} mt-1 text-[15px] text-foreground`}>
              {options.map((c) => (
                <option key={c} value={c}>
                  {nameIn(c, lang)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs text-muted">
          {t("ওয়ালেট", "Wallet")}
          <select
            value={isDebt(type) ? wallet : wallet || "cash"}
            onChange={(e) => setWallet(e.target.value as WalletId | "")}
            className={`${field} mt-1 text-[15px] text-foreground`}
          >
            {WALLETS.map((w) => (
              <option key={w.id} value={w.id}>
                {walletLabel(w, lang)}
              </option>
            ))}
            {isDebt(type) && <option value="">{t("ওয়ালেটে নয়", "No wallet")}</option>}
          </select>
        </label>
      </div>
      <label className="text-xs text-muted">
        {t("নোট", "Note")}
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder={t("যেমন: রিকশা ভাড়া", "e.g. Rickshaw fare")} className={`${field} mt-1 text-[15px] text-foreground`} />
      </label>
      <div className="mt-1 flex items-center justify-between">
        <button type="button" onClick={onRemove} className="min-h-11 rounded-full px-3 text-sm font-semibold text-[#c2432b]">
          {t("এটা বাদ দিন", "Remove this")}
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
              wallet: isDebt(type) ? wallet || undefined : wallet || "cash",
            })
          }
          className="min-h-11 rounded-full bg-brand px-5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {t("ঠিক আছে", "Done")}
        </button>
      </div>
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function VoiceClient(props: import("react").ComponentProps<typeof VoiceView>) {
  useRememberScreen("voice", props);
  return <VoiceView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function VoiceRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="voice" fallback={children} view={(props: import("react").ComponentProps<typeof VoiceView>) => <VoiceView {...props} />} />;
}
