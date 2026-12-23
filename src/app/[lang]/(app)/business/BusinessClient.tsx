"use client";

import { ArrowLeft, BriefcaseBusiness, ChevronLeft, ChevronRight, Info, Plus, Send } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import SwipeRow from "@/components/SwipeRow";
import { useWaitingItems } from "@/components/use-waiting-items";
import { parseAmountInput } from "@/lib/budget";
import {
  BIZ_KINDS,
  BIZ_MONTHS,
  BIZ_NOTE_MAX,
  bizMonth,
  bizParties,
  bizTrend,
  knownParties,
  needsParty,
  openCredit,
  PARTY_MAX,
  partyKey,
  partyLines,
  type BizEntry,
  type BizKind,
  type Party,
  type PartyCarry,
} from "@/lib/business";
import { focusOnOpen } from "@/lib/focus";
import { bn, money, monthLabel, shiftMonth, shortDate, shortMonth, taka } from "@/lib/format";
import { runOrKeep } from "@/lib/offline-run";
import { radioKeys } from "@/lib/radio-keys";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { shareText } from "@/lib/share";
import { applyBusiness } from "@/lib/waiting-apply";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";

interface Props {
  /** Every line of the last BIZ_MONTHS months. */
  entries: BizEntry[];
  /** What each party still owed from before them. */
  carry: PartyCarry[];
  today: string;
  /** True while the table's migration hasn't run. */
  missing: boolean;
}

type T = ReturnType<typeof useT>;

const KIND: Record<BizKind, { tone: string; dot: string; sign: string }> = {
  sale: { tone: "text-emerald-700", dot: "bg-emerald-500", sign: "+" },
  cost: { tone: "text-rose-600", dot: "bg-rose-500", sign: "−" },
  got: { tone: "text-sky-700", dot: "bg-sky-500", sign: "+" },
  paid: { tone: "text-amber-700", dot: "bg-amber-500", sign: "−" },
};

const kindName = (k: BizKind, t: T) => ({ sale: t("বিক্রি", "Sale"), cost: t("খরচ/কেনা", "Cost"), got: t("বাকি আদায়", "Collected"), paid: t("বাকি শোধ", "Paid back") })[k];

/** A line's second line: on credit, with whom, the note. */
function lineSub(e: BizEntry, t: T) {
  return [e.credit ? t("বাকিতে", "on credit") : null, e.party, e.note].filter(Boolean).join(" · ");
}

/** What is sent to a customer who owes: the sum, and the credit sales since they were last clear. */
function askText(p: Party, lines: BizEntry[], lang: "bn" | "en", t: T) {
  const sales = lines.filter((e) => e.kind === "sale" && e.credit).slice(0, 6).reverse();
  return [
    t(`${p.name}, আসসালামু আলাইকুম।`, `Hello ${p.name},`),
    t(`আমার কাছে আপনার বাকি ${taka(p.owed, lang)}।`, `You have ${taka(p.owed, lang)} outstanding with me.`),
    ...(sales.length ? ["", t("শেষ বাকিগুলো:", "The latest on credit:"), ...sales.map((e) => `• ${shortDate(e.date, lang)}${e.note ? ` · ${e.note}` : ""} — ${taka(e.amount, lang)}`)] : []),
    "",
    t("সুবিধামতো সময়ে পরিশোধ করলে খুশি হব। ধন্যবাদ।", "Please pay when it suits you. Thank you."),
  ].join("\n");
}

type Editing = { item: BizEntry | null; prefill?: Partial<BizEntry> };

/** The business's money: the month's sales, costs and profit, and who owes what. */
function BusinessView({ entries, carry, today, missing }: Props) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [tab, setTab] = useState<"book" | "credit">("book");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [openParty, setOpenParty] = useState<string | null>(null);

  const first = shiftMonth(thisMonth, -(BIZ_MONTHS - 1));
  const m = bizMonth(entries, month);
  const trend = useMemo(() => bizTrend(entries, thisMonth), [entries, thisMonth]);
  const trendMax = Math.max(1, ...trend.flatMap((x) => [x.sales, x.costs]));
  const lines = useMemo(() => entries.filter((e) => e.date.slice(0, 7) === month).sort((a, b) => b.date.localeCompare(a.date)), [entries, month]);
  const parties = useMemo(() => bizParties(entries, carry), [entries, carry]);
  const open = openCredit(parties);
  const names = useMemo(() => knownParties(entries, carry), [entries, carry]);
  const party = openParty ? parties.find((p) => p.key === openParty) ?? null : null;
  const partyRows = openParty ? partyLines(entries, openParty) : [];

  function remove(e: BizEntry) {
    confirm({
      title: t("মুছে ফেলবেন?", "Delete this?"),
      message: t("খাতার এই লাইনটা আর থাকবে না।", "This line will be gone from the book."),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () =>
        toast((await runOrKeep("deleteBizEntry", [e.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`খাতার লাইন মুছবে · ${kindName(e.kind, t)}`, `To delete · ${kindName(e.kind, t)}`), amount: e.amount })).message),
    });
  }

  const row = (e: BizEntry) => {
    const k = KIND[e.kind];
    return (
      <SwipeRow key={e.id} onEdit={() => setEditing({ item: e })} onDelete={() => remove(e)}>
        <button type="button" onClick={() => setEditing({ item: e })} className="flex w-full items-center gap-3 bg-white px-4 py-3 text-left">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${k.dot}`} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-slate-900">{kindName(e.kind, t)}</span>
            <span className="block truncate text-[11px] text-slate-500">{[shortDate(e.date, lang), lineSub(e, t)].filter(Boolean).join(" · ")}</span>
          </span>
          <span className={`font-num shrink-0 text-sm font-bold ${k.tone}`}>
            {k.sign}
            {money(e.amount)}
          </span>
        </button>
      </SwipeRow>
    );
  };

  const partyRow = (p: Party, side: "get" | "pay") => (
    <button key={`${side}-${p.key}`} type="button" onClick={() => setOpenParty(p.key)} className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3 text-left">
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-slate-900">{p.name}</span>
        <span className="block text-[11px] text-slate-500">{t(`শেষ লেনদেন ${shortDate(p.last, lang)}`, `Last ${shortDate(p.last, lang)}`)}</span>
      </span>
      <span className={`font-num shrink-0 text-sm font-extrabold ${side === "get" ? "text-emerald-700" : "text-rose-600"}`}>{money(side === "get" ? p.owed : p.owes)}</span>
    </button>
  );

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t("হোম", "Home")}
      </Link>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900">{t("ব্যবসার খাতা", "Business book")}</h2>
          <p className="text-xs text-slate-500">{t("বিক্রি, খরচ, লাভ আর বাকির হিসাব, সংসারের হিসাব থেকে আলাদা", "Sales, costs, profit and credit, apart from the household's")}</p>
        </div>
        <button type="button" onClick={() => setEditing({ item: null })} disabled={missing} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white disabled:opacity-50">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("লিখুন", "Add")}
        </button>
      </div>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => setMonth(shiftMonth(month, -1))} disabled={month <= first} aria-label={t("আগের মাস", "Previous month")} className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 disabled:opacity-30">
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <p className="text-sm font-bold text-slate-900" aria-live="polite">
          {monthLabel(month, lang)}
        </p>
        <button type="button" onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label={t("পরের মাস", "Next month")} className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 disabled:opacity-30">
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className={`${CARD} p-4`}>
        <p className="text-xs font-semibold text-slate-500">{m.profit >= 0 ? t("লাভ", "Profit") : t("লোকসান", "Loss")}</p>
        <p className={`font-num mt-0.5 text-3xl font-extrabold ${m.profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{money(Math.abs(m.profit))}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-emerald-50 p-3">
            <p className="text-[11px] font-semibold text-emerald-800">{t("বিক্রি", "Sales")}</p>
            <p className="font-num text-base font-extrabold text-slate-900">{money(m.sales)}</p>
            {m.creditSales > 0 && <p className="text-[10px] text-slate-600">{t(`বাকিতে ${money(m.creditSales)}`, `${money(m.creditSales)} on credit`)}</p>}
          </div>
          <div className="rounded-2xl bg-rose-50 p-3">
            <p className="text-[11px] font-semibold text-rose-700">{t("খরচ/কেনা", "Costs")}</p>
            <p className="font-num text-base font-extrabold text-slate-900">{money(m.costs)}</p>
            {m.creditCosts > 0 && <p className="text-[10px] text-slate-600">{t(`বাকিতে ${money(m.creditCosts)}`, `${money(m.creditCosts)} on credit`)}</p>}
          </div>
        </div>
        <p className="mt-3 text-[11px] text-slate-600">
          {t(`হাতে এল ${money(m.cashIn)} · গেল ${money(m.cashOut)}`, `Cash in ${money(m.cashIn)} · out ${money(m.cashOut)}`)}
        </p>
        {trend.some((x) => x.sales || x.costs) && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <div className="flex h-20 items-end justify-between gap-2" aria-hidden="true">
              {trend.map((x) => (
                <button key={x.month} type="button" tabIndex={-1} onClick={() => setMonth(x.month)} className="flex h-full flex-1 items-end justify-center gap-0.5" data-no-ripple>
                  <span className="w-2.5 rounded-t-sm bg-emerald-500" style={{ height: `${Math.max(2, Math.round((x.sales / trendMax) * 100))}%` }} />
                  <span className="w-2.5 rounded-t-sm bg-rose-400" style={{ height: `${Math.max(2, Math.round((x.costs / trendMax) * 100))}%` }} />
                </button>
              ))}
            </div>
            <div className="mt-1 flex justify-between gap-2" aria-hidden="true">
              {trend.map((x) => (
                <span key={x.month} className={`flex-1 text-center text-[10px] ${x.month === month ? "font-bold text-slate-900" : "text-slate-500"}`}>
                  {shortMonth(x.month, lang).split(" ")[0]}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div role="radiogroup" aria-label={t("দেখুন", "Show")} className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
        {(["book", "credit"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={tab === v}
            tabIndex={tab === v ? 0 : -1}
            onClick={() => setTab(v)}
            className={`min-h-11 rounded-xl px-1 text-xs ${tab === v ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`}
          >
            {v === "book" ? t("মাসের হিসাব", "This month's lines") : t(`বাকির খাতা${open.toGet.length + open.toPay.length ? ` (${bn(open.toGet.length + open.toPay.length, lang)})` : ""}`, `Credit${open.toGet.length + open.toPay.length ? ` (${open.toGet.length + open.toPay.length})` : ""}`)}
          </button>
        ))}
      </div>

      {tab === "book" ? (
        lines.length === 0 ? (
          <div className={`${CARD} p-6 text-center`}>
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <BriefcaseBusiness className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold text-slate-900">{t("এই মাসে খাতায় কিছু লেখা নেই", "Nothing in the book this month")}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {t(
                "দিনের বিক্রি একসাথে বা আলাদা করে লিখুন, মাল কেনা আর দোকানের খরচও। বাকিতে বিক্রি করলে ক্রেতার নাম দিন: বাকির খাতায় উঠে যাবে।",
                "Write the day's sales together or one by one, and stock bought and the shop's costs. Sold on credit? Give the customer's name: it goes into the credit book.",
              )}
            </p>
          </div>
        ) : (
          <div className={`${CARD} divide-y divide-slate-100`}>{lines.map(row)}</div>
        )
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-[11px] font-semibold text-emerald-800">{t("পাবো", "To collect")}</p>
              <p className="font-num text-lg font-extrabold text-slate-900">{money(open.getTotal)}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3">
              <p className="text-[11px] font-semibold text-rose-700">{t("দেবো", "To pay")}</p>
              <p className="font-num text-lg font-extrabold text-slate-900">{money(open.payTotal)}</p>
            </div>
          </div>
          {open.toGet.length === 0 && open.toPay.length === 0 ? (
            <p className={`${CARD} p-5 text-center text-xs text-slate-500`}>{t("কারও কাছে বাকি নেই, কাউকে দেওয়ারও নেই।", "Nobody owes, and nothing is owed.")}</p>
          ) : (
            <>
              {open.toGet.length > 0 && (
                <section>
                  <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("ক্রেতাদের কাছে পাবো", "Customers owe")}</h3>
                  <div className={`${CARD} divide-y divide-slate-100`}>{open.toGet.map((p) => partyRow(p, "get"))}</div>
                </section>
              )}
              {open.toPay.length > 0 && (
                <section>
                  <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("সাপ্লায়ারদের দেবো", "Owed to suppliers")}</h3>
                  <div className={`${CARD} divide-y divide-slate-100`}>{open.toPay.map((p) => partyRow(p, "pay"))}</div>
                </section>
              )}
            </>
          )}
        </>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "লাভ = মাসের বিক্রি − মাসের খরচ, বাকিতে হওয়াগুলোসহ। \"হাতে এল/গেল\"-তে শুধু যে টাকা সত্যিই হাত বদলেছে। এই খাতা সংসারের হিসাব, ওয়ালেট বা বাজেটে কিছু যোগ করে না।",
          "Profit = the month's sales − its costs, credit ones included. \"Cash in/out\" counts only money that changed hands. This book adds nothing to the household's entries, wallets or budgets.",
        )}
      </p>

      {party && (
        <Sheet title={party.name} onClose={() => setOpenParty(null)}>
          <div className="space-y-3 px-5 pb-5 pt-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-emerald-50 p-3">
                <p className="text-[11px] font-semibold text-emerald-800">{party.owed < 0 ? t("অগ্রিম দিয়েছেন", "Paid ahead") : t("পাবো", "Owes me")}</p>
                <p className="font-num text-base font-extrabold text-slate-900">{money(Math.abs(party.owed))}</p>
              </div>
              <div className="rounded-2xl bg-rose-50 p-3">
                <p className="text-[11px] font-semibold text-rose-700">{t("দেবো", "I owe")}</p>
                <p className="font-num text-base font-extrabold text-slate-900">{money(Math.max(0, party.owes))}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {party.owed > 0 && (
                <>
                  <button type="button" onClick={() => setEditing({ item: null, prefill: { kind: "got", party: party.name, amount: party.owed } })} className="min-h-11 flex-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white">
                    {t("আদায় লিখুন", "Write collected")}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await shareText(askText(party, partyRows, lang, t));
                      if (r === "copied") toast(t("কপি হয়েছে", "Copied"));
                    }}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-bold text-slate-800"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("তাগাদা পাঠান", "Send a reminder")}
                  </button>
                </>
              )}
              {party.owes > 0 && (
                <button type="button" onClick={() => setEditing({ item: null, prefill: { kind: "paid", party: party.name, amount: party.owes } })} className="min-h-11 flex-1 rounded-xl bg-rose-600 px-3 text-xs font-bold text-white">
                  {t("শোধ লিখুন", "Write paid back")}
                </button>
              )}
            </div>
            {partyRows.length > 0 && <div className={`${CARD} divide-y divide-slate-100`}>{partyRows.map(row)}</div>}
            {carry.some((c) => partyKey(c.name) === party.key) && (
              <p className="text-[11px] text-slate-500">{t(`${bn(BIZ_MONTHS, lang)} মাসের আগের বাকিও হিসাবে ধরা আছে।`, `Credit from more than ${BIZ_MONTHS} months ago is counted too.`)}</p>
            )}
          </div>
        </Sheet>
      )}

      {editing && (
        <BizSheet
          key={editing.item?.id ?? `new-${editing.prefill?.kind ?? ""}`}
          item={editing.item}
          prefill={editing.prefill}
          names={names}
          parties={parties}
          today={today}
          onClose={() => setEditing(null)}
          onDelete={
            editing.item
              ? () => {
                  const e = editing.item!;
                  setEditing(null);
                  remove(e);
                }
              : undefined
          }
          onSaved={(msg) => {
            setEditing(null);
            toast(msg);
          }}
        />
      )}
    </div>
  );
}

function BizSheet({
  item,
  prefill,
  names,
  parties,
  today,
  onClose,
  onSaved,
  onDelete,
}: {
  item: BizEntry | null;
  prefill?: Partial<BizEntry>;
  names: string[];
  parties: Party[];
  today: string;
  onClose: () => void;
  onSaved: (m: string) => void;
  onDelete?: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const start = item ?? prefill ?? {};
  const [kind, setKind] = useState<BizKind>(start.kind ?? "sale");
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : "");
  const [credit, setCredit] = useState(start.credit ?? false);
  const [party, setParty] = useState(start.party ?? "");
  const [note, setNote] = useState(start.note ?? "");
  const [date, setDate] = useState(start.date ?? today);
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();
  const box = "flex h-14 min-w-0 flex-col justify-center rounded-2xl border border-line bg-card px-3 focus-within:border-brand";
  const input = "w-full min-w-0 bg-transparent font-semibold outline-none";
  const canCredit = kind === "sale" || kind === "cost";
  const isCredit = canCredit && credit;
  const needs = needsParty(kind, isCredit);
  const known = parties.find((p) => p.key === partyKey(party));
  const openHint = known ? (kind === "got" && known.owed > 0 ? known.owed : kind === "paid" && known.owes > 0 ? known.owes : 0) : 0;
  const partyLabel =
    kind === "sale" || kind === "got"
      ? needs
        ? t("ক্রেতার নাম", "Customer")
        : t("ক্রেতার নাম (না দিলেও চলবে)", "Customer (optional)")
      : needs
        ? t("সাপ্লায়ার/দোকানের নাম", "Supplier")
        : t("কোথা থেকে (না দিলেও চলবে)", "From (optional)");

  return (
    <Sheet title={item ? t("খাতার লাইন বদলান", "Edit line") : t("খাতায় লিখুন", "Write in the book")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const value = parseAmountInput(amount);
          if (!(value && value > 0)) return setError(t("টাকার পরিমাণ দিন।", "Enter the amount."));
          if (needs && !party.trim()) return setError(t("কার কাছে বা কাকে, তার নাম দিন।", "Name who it is with."));
          setError("");
          const data = { id: item?.id, kind, amount: value, party: party.trim() || null, credit: isCredit, note: note.trim() || null, date };
          startSave(async () => {
            const res = await runOrKeep("saveBizEntry", [data], t, {
              done: item ? t("আপডেট হয়েছে", "Updated") : t("খাতায় লেখা হলো", "Written in the book"),
              label: t(`ব্যবসার খাতা · ${kindName(kind, t)}`, `Business · ${kindName(kind, t)}`),
              amount: value,
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-4"
      >
        <div role="radiogroup" aria-label={t("কী ধরনের", "Kind")} className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-100 p-1" onKeyDown={(e) => radioKeys(e)}>
          {BIZ_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              tabIndex={kind === k ? 0 : -1}
              onClick={() => setKind(k)}
              className={`min-h-11 rounded-xl px-0.5 text-[11px] leading-tight ${kind === k ? `bg-white font-bold shadow-sm ${KIND[k].tone}` : "font-semibold text-slate-600"}`}
            >
              {kindName(k, t)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className={box}>
            <label htmlFor="bzAmount" className="text-xs text-muted">
              {t("টাকা", "Amount")}
            </label>
            <input {...focusOnOpen(!item && !prefill)} id="bzAmount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={`font-num ${input}`} />
          </div>
          <label htmlFor="bzDate" className={`${box} relative`}>
            <span className="text-xs text-muted">{t("তারিখ", "Date")}</span>
            <span className="truncate font-semibold">{shortDate(date, lang)}</span>
            <input id="bzDate" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} onClick={(e) => e.currentTarget.showPicker?.()} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
        </div>
        {canCredit && (
          <button
            type="button"
            role="switch"
            aria-checked={credit}
            onClick={() => setCredit((c) => !c)}
            className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3 text-left transition hover:bg-slate-100"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-slate-900">{kind === "sale" ? t("বাকিতে বিক্রি", "Sold on credit") : t("বাকিতে কেনা", "Bought on credit")}</span>
              <span className="block text-[11px] text-slate-500">{kind === "sale" ? t("ক্রেতা পরে দেবেন", "The customer pays later") : t("সাপ্লায়ারকে পরে দেবেন", "You pay the supplier later")}</span>
            </span>
            <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${credit ? "bg-emerald-600" : "bg-slate-300"}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${credit ? "left-5.5" : "left-0.5"}`} />
            </span>
          </button>
        )}
        <div className={box}>
          <label htmlFor="bzParty" className="text-xs text-muted">
            {partyLabel}
          </label>
          <input id="bzParty" list="bzParties" value={party} onChange={(e) => setParty(e.target.value)} maxLength={PARTY_MAX} className={input} />
          <datalist id="bzParties">
            {names.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </div>
        {openHint > 0 && (
          <button type="button" onClick={() => setAmount(String(openHint))} className="min-h-10 px-1 text-left text-xs font-semibold text-emerald-700">
            {kind === "got" ? t(`খোলা বাকি ${money(openHint)}: পুরোটা লিখুন`, `${money(openHint)} open: fill in all of it`) : t(`দেওয়ার বাকি ${money(openHint)}: পুরোটা লিখুন`, `${money(openHint)} owed: fill in all of it`)}
          </button>
        )}
        <div className={box}>
          <label htmlFor="bzNote" className="text-xs text-muted">
            {t("নোট (কী বিক্রি/কেনা)", "Note (what was sold or bought)")}
          </label>
          <input id="bzNote" value={note} onChange={(e) => setNote(e.target.value)} maxLength={BIZ_NOTE_MAX} className={input} />
        </div>
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {onDelete && (
            <button type="button" onClick={onDelete} className="min-h-12 rounded-full bg-rose-50 px-5 font-bold text-rose-600">
              {t("মুছুন", "Delete")}
            </button>
          )}
          <button type="submit" disabled={pending} className="min-h-12 flex-1 rounded-full bg-brand font-bold text-white disabled:opacity-60">
            {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function BusinessClient(props: Props) {
  useRememberScreen("business", props);
  return <BusinessShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function BusinessRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="business" fallback={children} view={(props: Props) => <BusinessShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function BusinessShown(props: Props) {
  return <BusinessView {...useWaitingItems(props, applyBusiness)} />;
}
