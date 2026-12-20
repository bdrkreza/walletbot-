"use client";

import { ArrowLeftRight, ArrowRight, CloudOff, Pencil, Trash2 } from "lucide-react";
import { nameIn } from "@/lib/categories";
import { bn, dayLabel, money, shortDate, todayDhaka } from "@/lib/format";
import { changedRow, dequeue, restoreQueued, type QueuedItem } from "@/lib/offline-queue";
import { walletLabel, walletMeta } from "@/lib/wallets";
import { useAppUI } from "./AppUI";
import CatIcon from "./CatIcon";
import { useLang, useT } from "./LangProvider";
import { Sheet } from "./Sheet";

/** A change to something saved (taking it back leaves that as it is), not something new. */
const isChange = (item: QueuedItem) => !!changedRow(item) || item.kind === "debt" || item.kind === "untransfer" || item.kind === "action";

/** "আজ" or "গতকাল" for those days, else a short date. */
function when(date: string, lang: "bn" | "en") {
  const yesterday = new Date(`${todayDhaka()}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return date === todayDhaka() || date === yesterday.toISOString().slice(0, 10) ? dayLabel(date, lang) : shortDate(date, lang);
}

/**
 * The entries kept on this phone while offline, not yet sent: each can be changed (in the entry
 * sheet) or deleted, with a moment to take a delete back. Not on the server yet: the home list
 * shows the expenses and income among it (marked waiting), nothing else counts them.
 * `locked` while they are being sent, so one is never changed half-way through its send.
 */
export default function OfflineQueueSheet({ items, locked, onClose }: { items: QueuedItem[]; locked: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { editQueued, toast } = useAppUI();

  function drop(item: QueuedItem) {
    dequeue(item.id);
    // Taking back a waiting change to a saved entry leaves the entry as it is on the server.
    const message = isChange(item)
      ? t("বদলটি বাতিল হলো, হিসাব আগের মতোই থাকবে", "Change dropped; it stays as it was")
      : t("১টি অফলাইন হিসাব মুছে ফেলা হলো", "1 offline entry deleted");
    toast(message, { label: t("ফেরান", "Undo"), run: () => restoreQueued(item) });
  }

  return (
    <Sheet title={t(`নেট এলে সেভ হবে · ${bn(items.length, lang)}টি`, `Saves when you're back online · ${items.length}`)} onClose={onClose}>
      <div className="space-y-3 px-4 pb-6 pt-4">
        <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
          {t(
            "এগুলো এই ফোনেই রাখা আছে। খরচ আর আয় হোমের তালিকায় \"অপেক্ষায়\" চিহ্ন দিয়ে দেখায়, কিন্তু রিপোর্ট আর ওয়ালেটের আসল ব্যালেন্সে এখনো যোগ হয়নি। নেট এলে নিজে থেকেই সেভ হবে।",
            "These are kept on this phone. Expenses and income show on the home list marked \"Waiting\", but aren't in your reports or wallets' real balances yet. They save on their own when you're back online.",
          )}
        </p>

        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">{t("অপেক্ষায় কোনো হিসাব নেই", "Nothing waiting")}</p>
        ) : (
          <ul className="space-y-2">
            {items.map((item) => {
              const time = new Date(item.at).toLocaleTimeString(lang === "bn" ? "bn-BD" : "en-GB", { hour: "numeric", minute: "2-digit" });
              let icon, title, amountClass, sign, wallet;
              const note = "note" in item.input ? item.input.note : "";
              const date = "date" in item.input ? item.input.date : null;
              if (item.kind === "action") {
                icon = (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-200 text-slate-600" aria-hidden="true">
                    <Pencil className="h-4.5 w-4.5" />
                  </span>
                );
                title = item.input.label;
                amountClass = "text-slate-700";
                sign = "";
                wallet = t("বদল", "Change");
              } else if (item.kind === "debt") {
                const d = item.input;
                icon = (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-sm font-bold text-amber-700" aria-hidden="true">
                    {(d.person || "?").slice(0, 1)}
                  </span>
                );
                const what = !d.set
                  ? t("মুছবে", "To delete")
                  : d.set.settled === true
                    ? t("পরিশোধ", "Settle")
                    : d.set.settled === false
                      ? t("আবার চালু", "Reopen")
                      : t("বদল", "Change");
                title = `${what} · ${d.person}`;
                amountClass = d.set ? "text-amber-600" : "text-slate-400 line-through";
                sign = "";
                wallet = d.direction === "lent" ? t("পাবো", "Owes me") : t("দেবো", "I owe");
              } else if (item.kind === "untransfer") {
                const x = item.input;
                icon = (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700" aria-hidden="true">
                    <ArrowLeftRight className="h-5 w-5" />
                  </span>
                );
                title = (
                  <span className="flex items-center gap-1">
                    {t("মুছবে · ", "To delete · ")}
                    {walletLabel(walletMeta(x.from), lang)} <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" /> {walletLabel(walletMeta(x.to), lang)}
                  </span>
                );
                amountClass = "text-slate-400 line-through";
                sign = "";
                wallet = x.fee ? t(`চার্জ ${money(x.fee)}`, `Charge ${money(x.fee)}`) : t("ট্রান্সফার", "Transfer");
              } else if (item.kind === "transfer") {
                const from = walletMeta(item.input.from);
                const to = walletMeta(item.input.to);
                icon = (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-700" aria-hidden="true">
                    <ArrowLeftRight className="h-5 w-5" />
                  </span>
                );
                title = (
                  <span className="flex items-center gap-1">
                    {walletLabel(from, lang)} <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" /> {walletLabel(to, lang)}
                  </span>
                );
                amountClass = "text-sky-600";
                sign = "";
                wallet = item.input.fee ? t(`চার্জ ${money(item.input.fee)}`, `Charge ${money(item.input.fee)}`) : t("ট্রান্সফার", "Transfer");
              } else if (item.kind === "delete") {
                const d = item.input;
                icon = <CatIcon name={d.category} size="lg" />;
                title = t(`মুছবে · ${nameIn(d.category, lang)}`, `To delete · ${nameIn(d.category, lang)}`);
                amountClass = "text-slate-400 line-through";
                sign = "";
                wallet = walletLabel(walletMeta(d.wallet), lang);
              } else {
                const e = item.input;
                const due = e.mode === "due";
                icon = due ? (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-sm font-bold text-amber-700" aria-hidden="true">
                    {(e.person || "?").slice(0, 1)}
                  </span>
                ) : (
                  <CatIcon name={e.category ?? ""} size="lg" />
                );
                title = due
                  ? e.direction === "borrowed"
                    ? t(`${e.person} — দেবো`, `${e.person} — I owe`)
                    : t(`${e.person} — পাবো`, `${e.person} — owes me`)
                  : e.id
                    ? t(`বদল · ${nameIn(e.category ?? "", lang)}`, `Change · ${nameIn(e.category ?? "", lang)}`)
                    : nameIn(e.category ?? "", lang);
                amountClass = due ? "text-amber-600" : e.mode === "income" ? "text-emerald-600" : "text-rose-600";
                sign = due ? "" : e.mode === "income" ? "+" : "−";
                wallet = e.wallet ? walletLabel(walletMeta(e.wallet), lang) : t("ওয়ালেটে নয়", "No wallet");
              }
              return (
                <li key={item.id} className="flex items-center gap-2.5 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
                  {icon}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="min-w-0 truncate text-sm font-semibold text-slate-900">{title}</span>
                      {item.input.amount !== undefined && (
                        <span className={`font-num ml-auto shrink-0 text-sm font-bold ${amountClass}`}>
                          {sign}
                          {money(item.input.amount)}
                        </span>
                      )}
                    </div>
                    {note && <p className="truncate text-xs text-slate-500">{note}</p>}
                    <p className="truncate text-[11px] text-slate-400">
                      {date ? `${when(date, lang)} · ` : ""}
                      {wallet} · {t(`রাখা ${time}`, `kept ${time}`)}
                    </p>
                  </div>
                  {(item.kind === "entry" || item.kind === "transfer") && <button
                    type="button"
                    disabled={locked}
                    onClick={() => editQueued(item)}
                    aria-label={t("এডিট করুন", "Edit")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200/70 text-slate-700 hover:bg-slate-200 disabled:opacity-40"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>}
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => drop(item)}
                    aria-label={isChange(item) ? t("বদলটি বাতিল করুন", "Drop this change") : t("মুছুন", "Delete")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {locked && <p className="text-center text-xs text-slate-500">{t("এখন সেভ হচ্ছে, একটু অপেক্ষা করুন…", "Saving now, please wait…")}</p>}
      </div>
    </Sheet>
  );
}
