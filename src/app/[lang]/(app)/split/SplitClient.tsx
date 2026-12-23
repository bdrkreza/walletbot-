"use client";

import { onlineOnly } from "@/lib/offline-run";
import { ArrowLeft, Camera, ChevronRight, Info, Minus, Plus, Send, Share2, Trash2, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { useAppUI, WalletChoice } from "@/components/AppUI";
import CategoryPicker from "@/components/CategoryPicker";
import CatIcon from "@/components/CatIcon";
import ContactButton from "@/components/ContactButton";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import type { Lang } from "@/lib/i18n";
import { Sheet } from "@/components/Sheet";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import { bn, money, shortDate } from "@/lib/format";
import { shrinkPhoto } from "@/lib/image";
import { radioKeys } from "@/lib/radio-keys";
import { isStandIn, standInName } from "@/lib/split-names";
import {
  itemsBill,
  itemsFor,
  MAX_ITEMS,
  MAX_PEOPLE,
  ME,
  personKey,
  roundShares,
  settle,
  shares as shareOut,
  splitProblem,
  type Extras,
  type HadItem,
  type Person,
  type RoundTo,
  type SplitItem,
  type SplitMode,
  type Transfer,
} from "@/lib/split-bill";
import { isWallet, type WalletId } from "@/lib/wallets";
import { deleteSplitGroup, forgetSplit, savePayNote, saveSplitGroup, splitBill } from "./actions";
import { focusOnOpen } from "@/lib/focus";
import { shareText } from "@/lib/share";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";

/** A split saved before, as the list of past splits shows it. */
export interface PastSplit {
  id: string;
  title: string;
  /** The user's own note: what was eaten, where. */
  note: string;
  total: number;
  date: string;
  people: { name: string; me: boolean; share: number; paid: number }[];
  /** The user's own dues it made; `settled` null when the due is gone. */
  dues: { id: string | null; name: string; direction: "lent" | "borrowed"; amount: number; settled: boolean | null }[];
  /** Payments between two others. */
  transfers: Transfer[];
  /** Split by item: what there was and who had it (by name, the user as "", none: everyone). */
  items: { name: string; price: number; who: string[] }[];
}

/** What the screen starts with: an expense from Home (`tx`), or a bill told to the chat. */
export interface SplitPrefill {
  tx: string | null;
  total: number;
  title: string;
  date: string | null;
  category: string | null;
  sub: string | null;
  wallet: string | null;
  /** People without names, besides `names`. */
  count: number;
  names: string[];
}

interface Group {
  id: string;
  name: string;
  people: string[];
}

interface Props {
  today: string;
  known: string[];
  groups: Group[];
  payNote: string;
  splits: PastSplit[];
  /** False while the migration for groups and past splits hasn't run. */
  ready: boolean;
  prefill: SplitPrefill | null;
}

type T = ReturnType<typeof useT>;
type Payer = "me" | "other" | "many";

const CARD = "card-shadow overflow-hidden rounded-3xl border border-slate-900/6 bg-white";
const EMPTY_EXTRAS = { vat: "", service: "", tip: "", discount: "" };

const num = (s: string) => {
  const v = parseAmountInput(s);
  return v !== null && Number.isFinite(v) ? v : 0;
};

function SplitView({ today, known, groups, payNote, splits, ready, prefill }: Props) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const router = useRouter();
  const { toast, confirm } = useAppUI();
  const fromTx = prefill?.tx ?? null;
  const fresh = () => ({
    title: prefill?.title ?? "",
    total: prefill?.total ? String(prefill.total) : "",
    date: prefill?.date ?? today,
    category: prefill?.category ?? "খাবার",
    sub: prefill?.sub ?? null,
    wallet: (isWallet(prefill?.wallet) ? prefill!.wallet : "cash") as WalletId,
    people: [...(prefill?.names ?? []), ...Array.from({ length: prefill?.count ?? 0 }, (_, i) => standInName(i + 1, lang))].slice(0, MAX_PEOPLE),
  });
  const [start] = useState(fresh);
  const [title, setTitle] = useState(start.title);
  const [note, setNote] = useState("");
  const [total, setTotal] = useState(start.total);
  const [date, setDate] = useState(start.date);
  const [category, setCategory] = useState(start.category);
  const [sub, setSub] = useState<string | null>(start.sub);
  const [picking, setPicking] = useState(false);
  const [wallet, setWallet] = useState<WalletId>(start.wallet);
  const [walletOpen, setWalletOpen] = useState(false);
  const [people, setPeople] = useState<string[]>(start.people);
  const [name, setName] = useState("");
  const [meIn, setMeIn] = useState(true);
  const [payer, setPayer] = useState<Payer>("me");
  const [otherPayer, setOtherPayer] = useState<string>("");
  const [paidBy, setPaidBy] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<SplitMode>("equal");
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [items, setItems] = useState<SplitItem[]>([]);
  const [extras, setExtras] = useState(EMPTY_EXTRAS);
  const [roundTo, setRoundTo] = useState<RoundTo>(0);
  const [error, setError] = useState("");
  const [pending, startSave] = useTransition();
  const [reading, setReading] = useState(false);
  const [groupSheet, setGroupSheet] = useState(false);
  const [noteSheet, setNoteSheet] = useState(false);
  const [openPast, setOpenPast] = useState<string | null>(null);
  const photo = useRef<HTMLInputElement>(null);

  const validCategory = catalog.names("expense").includes(category) ? category : "অন্যান্য";
  const extraValues: Extras = { vat: num(extras.vat), service: num(extras.service), tip: num(extras.tip), discount: num(extras.discount) };
  const bill = itemsBill(items, extraValues);
  const totalValue = mode === "items" ? bill.total : num(total);
  const hasTotal = totalValue > 0;
  const label = (k: string) => (k === ME ? t("আমি", "Me") : k);

  // Everyone sharing (the user first when in it), and everyone who could have paid.
  const keys = useMemo(() => [...(meIn ? [ME] : []), ...people], [meIn, people]);
  const everyone = useMemo(() => [ME, ...people], [people]);
  const raw = shareOut({
    mode,
    total: totalValue,
    keys,
    typed: keys.map((k) => (k === ME ? null : parseAmountInput(custom[k] ?? ""))),
    weights: keys.map((k) => {
      const w = parseAmountInput(weights[k] ?? "");
      return w !== null && w > 0 ? w : weights[k] === undefined || weights[k] === "" ? 1 : 0;
    }),
    items,
    extras: extraValues,
  });
  const parts = mode === "custom" ? raw : roundShares(keys, raw, roundTo);
  const shareOf = (k: string) => {
    const i = keys.indexOf(k);
    return i >= 0 ? (parts[i] ?? 0) : 0;
  };
  const payerName = fromTx ? ME : payer === "me" ? ME : payer === "other" ? (people.includes(otherPayer) ? otherPayer : "") : null;
  const paidOf = (k: string) => (payerName !== null ? (k === payerName ? totalValue : 0) : num(paidBy[k] ?? ""));
  const persons: Person[] = everyone.map((k) => ({ key: k, share: shareOf(k), paid: paidOf(k) }));
  const paidSum = persons.reduce((a, p) => a + p.paid, 0);
  const problem = hasTotal && people.length ? splitProblem(totalValue, persons) : null;
  const transfers = hasTotal && !problem ? settle(persons) : [];

  /** The whole split in a few lines, for the group's chat. */
  function splitText() {
    return [
      `${title.trim() || t("বিল ভাগ", "Split bill")} · ${t("মোট", "Total")} ${money(totalValue)}`,
      ...(note.trim() ? [note.trim()] : []),
      ...keys.map((k) => `${label(k)}: ${money(shareOf(k))}`),
      ...(transfers.length ? ["", t("কে কাকে দেবে:", "Who pays whom:"), ...transfers.map((x) => `${label(x.from)} → ${label(x.to)}: ${money(x.amount)}`)] : []),
      ...(payNote ? ["", t(`আমাকে পাঠাতে: ${payNote}`, `To pay me: ${payNote}`)] : []),
    ].join("\n");
  }

  // People without a name: "বন্ধু ১", "বন্ধু ২" in the list, owed like anyone else.
  const standIns = people.filter(isStandIn).length;
  function addStandIn() {
    let n = 1;
    while (people.includes(standInName(n, lang))) n++;
    setPeople([...people, standInName(n, lang)]);
  }
  function removePerson(p: string) {
    setPeople(people.filter((x) => x !== p));
    setItems(items.map((it) => ({ ...it, who: it.who.filter((w) => w !== p) })));
    if (otherPayer === p) setOtherPayer("");
  }
  function removeStandIn() {
    const last = people.findLast(isStandIn);
    if (last) removePerson(last);
  }
  function addMany(names: string[]) {
    const next = [...people];
    for (const raw of names) {
      const n = raw.trim().replace(/\s+/g, " ").slice(0, 60);
      if (next.length >= MAX_PEOPLE) break;
      if (n && !next.some((p) => personKey(p) === personKey(n))) next.push(n);
    }
    setPeople(next);
  }
  function add(raw: string) {
    addMany([raw]);
    setName("");
  }

  /** A clean form for the next bill. */
  function reset() {
    const f = fresh();
    setTitle(f.title);
    setNote("");
    setTotal(f.total);
    setDate(f.date);
    setCategory(f.category);
    setSub(f.sub);
    setWallet(f.wallet);
    setPeople([]);
    setName("");
    setMeIn(true);
    setPayer("me");
    setOtherPayer("");
    setPaidBy({});
    setMode("equal");
    setCustom({});
    setWeights({});
    setItems([]);
    setExtras(EMPTY_EXTRAS);
    setRoundTo(0);
    setError("");
  }

  function problemText(p: NonNullable<ReturnType<typeof splitProblem>>) {
    return {
      total: t("মোট বিলের অঙ্ক দিন।", "Enter the bill total."),
      people: t("যাদের সাথে ভাগ করবেন, তাদের নাম দিন, বা কতজন তা দিন।", "Add the people you're splitting with, or how many they are."),
      negative: t("অন্যদের ভাগ মোট বিলের চেয়ে বেশি হয়ে গেছে।", "Their parts add up to more than the total."),
      parts: t("ভাগগুলোর যোগফল মোট বিলের সমান হতে হবে।", "The parts must add up to the total."),
      paid: t(`যারা দিয়েছেন তাদের টাকা মোট বিলের সমান হতে হবে (এখন ${money(paidSum)})।`, `What was paid must come to the total (now ${money(paidSum)}).`),
      nothing: t("এই বিলে আপনার ভাগও নেই, আপনি কিছু দেনওনি: আপনার হিসাবে লেখার কিছু নেই।", "You neither share in this bill nor paid any of it: nothing to write in your accounts."),
    }[p];
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim()) add(name);
    if (!hasTotal) return setError(mode === "items" ? t("অন্তত একটা জিনিস আর তার দাম দিন।", "Add at least one item and its price.") : t("মোট বিলের অঙ্ক দিন।", "Enter the bill total."));
    if (people.length === 0) return setError(problemText("people"));
    if (payer === "other" && !payerName) return setError(t("কে বিল দিয়েছেন, তাকে বাছুন।", "Choose who paid the bill."));
    if (problem) return setError(problemText(problem));
    setError("");
    startSave(async () => {
      const res = await onlineOnly(t, () =>
        splitBill({
          title,
          note,
          total: totalValue,
          date,
          category: validCategory,
          sub,
          wallet,
          people: persons.map((p) => ({ name: p.key === ME ? "" : p.key, me: p.key === ME, share: p.share, paid: p.paid })),
          tx: fromTx,
          ...(mode === "items" ? { items: items.map((it) => ({ name: it.name, price: it.price, who: it.who.map((w) => (w === ME ? "" : w)) })), extras: extraValues } : {}),
        }),
      );
      // Not saved: everything typed stays, with the reason under the form.
      if (!res.ok) return setError(res.message);
      toast(res.warning ? `${res.message} · ⚠ ${res.warning}` : res.message);
      if (fromTx) return router.replace("/");
      reset();
      document.querySelector<HTMLElement>("main[data-pull]")?.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /** Reads a bill's photo line by line into the items. */
  async function readPhoto(file: File) {
    if (!navigator.onLine) return toast(t("রসিদ পড়তে নেট লাগবে।", "Reading a bill needs a connection."));
    setReading(true);
    try {
      const { data, type } = await shrinkPhoto(file);
      const res = await fetch("/api/bill-items", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: data, type }) });
      if (res.status === 429) return toast(t("এখন অনেক বেশি চাওয়া হয়েছে, একটু পরে চেষ্টা করুন।", "Too many tries just now; try again shortly."));
      if (!res.ok) return toast(t("রসিদটা পড়া গেল না।", "Couldn't read that bill."));
      const got = (await res.json()) as { items: { name: string; price: number }[]; vat: number; service: number; tip: number; discount: number; total: number; shop: string };
      if (!got.items.length) return toast(t("রসিদে কোনো জিনিস পড়া গেল না।", "No items could be read on that bill."));
      const read = got.items.slice(0, MAX_ITEMS).map((it) => ({ id: crypto.randomUUID(), name: it.name, price: it.price, who: [] as string[] }));
      const subtotal = read.reduce((a, it) => a + it.price, 0);
      const pct = (amount: number) => (amount > 0 && subtotal > 0 ? String(Math.round((amount / subtotal) * 1e8) / 1e6) : "");
      setItems(read);
      setExtras({ vat: pct(got.vat), service: pct(got.service), tip: got.tip ? String(got.tip) : "", discount: got.discount ? String(got.discount) : "" });
      if (!title.trim() && got.shop) setTitle(got.shop);
      const sum = itemsBill(read, { vat: num(pct(got.vat)), service: num(pct(got.service)), tip: got.tip, discount: got.discount }).total;
      if (got.total && Math.abs(got.total - sum) >= 1) toast(t(`রসিদের মোট ${money(got.total)}, পড়া হিসাবে ${money(sum)}: একবার মিলিয়ে নিন।`, `The bill says ${money(got.total)}, the reading comes to ${money(sum)}: please check.`));
      else toast(t(`${bn(read.length, lang)}টি জিনিস পড়া হয়েছে: কোনটা কার, বেছে দিন।`, `${read.length} items read: mark whose each is.`));
    } catch {
      toast(t("রসিদটা পড়া গেল না।", "Couldn't read that bill."));
    } finally {
      setReading(false);
      if (photo.current) photo.current.value = "";
    }
  }

  const row = "flex w-full items-center gap-3 px-4 py-3.5 text-left";
  const rowLabel = "w-16 shrink-0 text-sm font-semibold text-slate-500";
  const segBox = "grid gap-1 rounded-2xl bg-slate-100 p-1";
  const seg = (on: boolean) => `min-h-10 rounded-xl px-1 text-xs ${on ? "bg-white font-bold text-slate-900 shadow-sm" : "font-semibold text-slate-600"}`;
  const smallInput = "font-num w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-right text-sm font-bold focus:border-emerald-500 focus:outline-hidden";
  const MODES: [SplitMode, string][] = [
    ["equal", t("সমান", "Equal")],
    ["custom", t("আলাদা", "Custom")],
    ["ratio", t("অনুপাতে", "Ratio")],
    ["items", t("জিনিস ধরে", "By item")],
  ];
  const PAYERS: [Payer, string][] = [
    ["me", t("আমি", "Me")],
    ["other", t("অন্য কেউ", "Someone else")],
    ["many", t("কয়েকজন মিলে", "Several")],
  ];

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/dues" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("বাকি ও পাওনা", "Dues")}
      </Link>
      <h2 className="text-lg font-bold text-slate-900">{t("বিল ভাগ করুন", "Split a bill")}</h2>

      {fromTx && (
        <p className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-800">
          {t(
            `হোমের খরচ থেকে: পুরো ${money(prefill!.total)} আপনি দিয়েছেন। সেভ করলে খরচটা আপনার ভাগ হয়ে যাবে, বাকিদের ভাগ পাওনায়।`,
            `From Home's expense: you paid all ${money(prefill!.total)}. Saving makes that expense your part, and the others' parts money owed to you.`,
          )}
        </p>
      )}

      <form autoComplete="off" onSubmit={submit} className="space-y-4">
        {mode === "items" ? (
          <div className="text-center">
            <p className="font-num text-5xl font-extrabold text-slate-900">{money(bill.total)}</p>
            <p className="mt-1 text-[11px] text-slate-500">{t("জিনিসের দাম আর যোগ-বিয়োগ থেকে", "From the items and what is added or taken off")}</p>
          </div>
        ) : (
          <div className="flex items-baseline justify-center gap-1">
            <span className="font-num text-3xl font-extrabold text-slate-300">৳</span>
            <input
              {...focusOnOpen(!prefill)}
              inputMode="decimal"
              aria-label={t("মোট বিল", "Bill total")}
              value={total}
              readOnly={!!fromTx}
              onChange={(e) => setTotal(e.target.value)}
              placeholder="0"
              size={Math.max(total.length, 1)}
              className="font-num min-w-[1ch] max-w-full bg-transparent text-center text-5xl font-extrabold text-slate-900 placeholder:text-slate-300 focus:outline-hidden"
            />
          </div>
        )}

        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-100">
          <label className={row}>
            <span className={rowLabel}>{t("কিসের", "For")}</span>
            <input
              value={title}
              maxLength={60}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("যেমন: রেস্টুরেন্ট, পিকনিক", "e.g. Dinner, picnic")}
              className="min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
            />
          </label>
          {/* The whole row is the field: a tap anywhere on it writes, and it grows with what is written. */}
          <label className="block cursor-text px-4 py-3.5">
            <span className="block text-sm font-semibold text-slate-500">{t("নোট", "Note")}</span>
            <textarea
              value={note}
              maxLength={150}
              rows={1}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("কী কী খেয়েছেন, কোথায়…", "What you had, where…")}
              className="mt-1 block w-full resize-none overflow-hidden bg-transparent text-sm font-semibold leading-relaxed text-slate-900 [field-sizing:content] placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
            />
          </label>
          {!fromTx && (
            <>
              <button type="button" onClick={() => setPicking(true)} className={`${row} hover:bg-slate-50`}>
                <span className={rowLabel}>{t("খাত", "Category")}</span>
                <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                  <CatIcon name={validCategory} size="sm" />
                  <span className="truncate text-sm font-bold text-slate-900">
                    {nameIn(validCategory, lang)}
                    {sub && <span className="font-semibold text-slate-500"> › {catalog.subName(validCategory, sub, lang)}</span>}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
              </button>
              <WalletChoice label={t("ওয়ালেট", "Wallet")} value={wallet} open={walletOpen} onOpen={setWalletOpen} onChange={setWallet} />
              <label className={row}>
                <span className={rowLabel}>{t("তারিখ", "Date")}</span>
                <input
                  type="date"
                  value={date}
                  max={today}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 focus:outline-hidden"
                />
              </label>
            </>
          )}
        </div>

        <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-100">
          <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Users className="h-4 w-4 text-slate-400" /> {t("কার কার সাথে", "Split with")}
          </h3>
          <div className="flex gap-2">
            <input
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  add(name);
                }
              }}
              placeholder={t("নাম লিখে যোগ করুন", "Type a name and add")}
              aria-label={t("নাম", "Name")}
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
            />
            <ContactButton multiple onPick={addMany} className="w-11 ring-1 ring-slate-200" />
            <button type="button" onClick={() => add(name)} aria-label={t("যোগ করুন", "Add")} className="rounded-xl bg-emerald-600 px-3 text-white hover:bg-emerald-700">
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-xs font-semibold text-slate-500">{t("নাম ছাড়া কতজন", "How many without names")}</span>
            <div className="flex items-center rounded-xl bg-slate-50 ring-1 ring-slate-200" role="group" aria-label={t("নাম ছাড়া কতজন", "How many without names")}>
              <button type="button" onClick={removeStandIn} disabled={standIns === 0} aria-label={t("একজন কম", "One fewer")} className="rounded-l-xl p-2 text-slate-600 hover:text-emerald-700 disabled:opacity-40">
                <Minus className="h-4 w-4" />
              </button>
              <span aria-live="polite" className="font-num w-8 text-center text-sm font-bold text-slate-900">
                {bn(standIns, lang)}
              </span>
              <button type="button" onClick={addStandIn} disabled={people.length >= MAX_PEOPLE} aria-label={t("একজন বেশি", "One more")} className="rounded-r-xl p-2 text-slate-600 hover:text-emerald-700 disabled:opacity-40">
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          {(groups.length > 0 || known.some((k) => !people.some((p) => personKey(p) === personKey(k)))) && (
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => addMany(g.people)}
                  className="shrink-0 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-bold text-indigo-600 ring-1 ring-indigo-200"
                >
                  <Users className="mr-1 inline h-3 w-3" aria-hidden="true" />
                  {g.name} ({bn(g.people.length, lang)})
                </button>
              ))}
              {known
                .filter((k) => !people.some((p) => personKey(p) === personKey(k)))
                .map((k) => (
                  <button key={k} type="button" onClick={() => add(k)} className="shrink-0 rounded-full bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 hover:text-emerald-700 hover:ring-emerald-300">
                    + {k}
                  </button>
                ))}
            </div>
          )}

          <ul className="divide-y divide-slate-100">
            <li className="flex items-center gap-2 py-2.5">
              <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-slate-800">
                <input type="checkbox" checked={meIn} onChange={(e) => setMeIn(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
                {t("আমিও ভাগে আছি", "I share in it too")}
              </label>
            </li>
            {people.map((p) => (
              <li key={p} className="flex items-center gap-2 py-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{p}</span>
                <button type="button" onClick={() => removePerson(p)} aria-label={t(`${p} বাদ দিন`, `Remove ${p}`)} className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          {people.filter((p) => !isStandIn(p)).length >= 2 && ready && (
            <button type="button" onClick={() => setGroupSheet(true)} className="min-h-10 text-xs font-bold text-indigo-600">
              {t("এই নামগুলো দল হিসেবে রাখুন", "Keep these names as a group")}
            </button>
          )}
          {groups.length > 0 && people.filter((p) => !isStandIn(p)).length < 2 && (
            <button type="button" onClick={() => setGroupSheet(true)} className="min-h-10 text-xs font-bold text-slate-500">
              {t("দলগুলো সাজান", "Manage groups")}
            </button>
          )}
        </section>

        {!fromTx && (
          <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-100">
            <h3 className="text-sm font-bold text-slate-900">{t("বিল কে দিল", "Who paid")}</h3>
            <div role="radiogroup" aria-label={t("বিল কে দিল", "Who paid")} className={`${segBox} grid-cols-3`} onKeyDown={(e) => radioKeys(e)}>
              {PAYERS.map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={payer === v} tabIndex={payer === v ? 0 : -1} onClick={() => setPayer(v)} className={seg(payer === v)}>
                  {l}
                </button>
              ))}
            </div>
            {payer === "other" &&
              (people.length === 0 ? (
                <p className="text-xs text-slate-500">{t("আগে ওপরে নাম যোগ করুন।", "Add names above first.")}</p>
              ) : (
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("কে দিলেন", "Who paid")}>
                  {people.map((p) => (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={otherPayer === p}
                      onClick={() => setOtherPayer(p)}
                      className={`min-h-9 rounded-full px-3 text-xs font-bold ring-1 ${otherPayer === p ? "bg-emerald-600 text-white ring-emerald-600" : "bg-slate-50 text-slate-700 ring-slate-200"}`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              ))}
            {payer === "many" && (
              <ul className="divide-y divide-slate-100">
                {everyone.map((k) => (
                  <li key={k} className="flex items-center gap-2 py-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{label(k)}</span>
                    <input
                      inputMode="decimal"
                      value={paidBy[k] ?? ""}
                      onChange={(e) => setPaidBy({ ...paidBy, [k]: e.target.value })}
                      placeholder="0"
                      aria-label={t(`${label(k)} কত দিলেন`, `What ${label(k)} paid`)}
                      className={smallInput}
                    />
                  </li>
                ))}
                {hasTotal && Math.round((totalValue - paidSum) * 100) !== 0 && (
                  <li className={`pt-2 text-xs font-semibold ${totalValue - paidSum < 0 ? "text-rose-600" : "text-amber-700"}`}>
                    {totalValue - paidSum > 0 ? t(`আরও ${money(totalValue - paidSum)} কে দিল, তা বাকি`, `${money(totalValue - paidSum)} still to account for`) : t(`মোটের চেয়ে ${money(paidSum - totalValue)} বেশি`, `${money(paidSum - totalValue)} more than the total`)}
                  </li>
                )}
              </ul>
            )}
          </section>
        )}

        <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-100">
          <h3 className="text-sm font-bold text-slate-900">{t("কীভাবে ভাগ", "How to share")}</h3>
          <div role="radiogroup" aria-label={t("কীভাবে ভাগ", "How to share")} className={`${segBox} grid-cols-4`} onKeyDown={(e) => radioKeys(e)}>
            {MODES.filter(([v]) => !(fromTx && v === "items")).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={mode === v} tabIndex={mode === v ? 0 : -1} onClick={() => setMode(v)} className={seg(mode === v)}>
                {l}
              </button>
            ))}
          </div>

          {mode === "items" && (
            <div className="space-y-3">
              <input ref={photo} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && void readPhoto(e.target.files[0])} />
              <button
                type="button"
                onClick={() => photo.current?.click()}
                disabled={reading}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sky-50 text-xs font-bold text-sky-700 ring-1 ring-sky-200 disabled:opacity-60"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {reading ? t("রসিদ পড়া হচ্ছে…", "Reading the bill…") : t("রসিদের ছবি থেকে জিনিস পড়ুন", "Read the items off a bill's photo")}
              </button>
              {items.map((it, idx) => (
                <div key={it.id} className="space-y-2 rounded-2xl bg-slate-50 p-3">
                  <div className="flex items-center gap-2">
                    <input
                      value={it.name}
                      maxLength={60}
                      onChange={(e) => setItems(items.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x)))}
                      placeholder={t(`জিনিস ${bn(idx + 1, lang)}`, `Item ${idx + 1}`)}
                      aria-label={t("জিনিসের নাম", "Item name")}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm font-semibold focus:border-emerald-500 focus:outline-hidden"
                    />
                    <input
                      inputMode="decimal"
                      value={it.price ? String(it.price) : ""}
                      onChange={(e) => setItems(items.map((x) => (x.id === it.id ? { ...x, price: num(e.target.value) } : x)))}
                      placeholder="0"
                      aria-label={t("দাম", "Price")}
                      className={`${smallInput} bg-white`}
                    />
                    <button type="button" onClick={() => setItems(items.filter((x) => x.id !== it.id))} aria-label={t("জিনিসটা বাদ দিন", "Remove item")} className="rounded-lg p-1 text-slate-400 hover:text-rose-600">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1" role="group" aria-label={t("কে খেয়েছেন/নিয়েছেন", "Who had it")}>
                    {keys.map((k) => {
                      const on = it.who.includes(k);
                      return (
                        <button
                          key={k}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setItems(items.map((x) => (x.id === it.id ? { ...x, who: on ? x.who.filter((w) => w !== k) : [...x.who, k] } : x)))}
                          className={`min-h-8 rounded-full px-2.5 text-[11px] font-bold ring-1 ${on ? "bg-emerald-600 text-white ring-emerald-600" : "bg-white text-slate-600 ring-slate-200"}`}
                        >
                          {label(k)}
                        </button>
                      );
                    })}
                    {it.who.length === 0 && <span className="self-center text-[10px] text-slate-500">{t("কেউ বাছা নেই: সবাই ভাগ করবে", "None picked: everyone shares it")}</span>}
                  </div>
                </div>
              ))}
              {items.length < MAX_ITEMS && (
                <button
                  type="button"
                  onClick={() => setItems([...items, { id: crypto.randomUUID(), name: "", price: 0, who: [] }])}
                  className="flex min-h-10 w-full items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-600"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {t("জিনিস যোগ করুন", "Add an item")}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["vat", t("VAT %", "VAT %")],
                    ["service", t("সার্ভিস চার্জ %", "Service %")],
                    ["tip", t("টিপ ৳", "Tip ৳")],
                    ["discount", t("ছাড় ৳", "Discount ৳")],
                  ] as const
                ).map(([k, l]) => (
                  <label key={k} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                    {l}
                    <input inputMode="decimal" value={extras[k]} onChange={(e) => setExtras({ ...extras, [k]: e.target.value })} placeholder="0" className="font-num w-16 bg-transparent text-right text-sm font-bold text-slate-900 focus:outline-hidden" />
                  </label>
                ))}
              </div>
              {items.length > 0 && (
                <p className="text-[11px] text-slate-500">
                  {[
                    t(`জিনিস ${money(bill.subtotal)}`, `Items ${money(bill.subtotal)}`),
                    bill.vat ? `VAT ${money(bill.vat)}` : null,
                    bill.service ? t(`সার্ভিস ${money(bill.service)}`, `Service ${money(bill.service)}`) : null,
                    extraValues.tip ? t(`টিপ ${money(extraValues.tip)}`, `Tip ${money(extraValues.tip)}`) : null,
                    extraValues.discount ? t(`ছাড় −${money(extraValues.discount)}`, `Discount −${money(extraValues.discount)}`) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {t(" · প্রত্যেকের খাওয়ার অনুপাতে ভাগ", " · shared in proportion to what each had")}
                </p>
              )}
            </div>
          )}

          <ul className="divide-y divide-slate-100">
            {keys.map((k) => (
              <li key={k} className="flex items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
                  {label(k)}
                  {mode === "custom" && k === ME && <span className="text-xs font-normal text-slate-500"> {t("(বাকিটা)", "(the rest)")}</span>}
                </span>
                {mode === "custom" && k !== ME && (
                  <input inputMode="decimal" value={custom[k] ?? ""} onChange={(e) => setCustom({ ...custom, [k]: e.target.value })} placeholder="0" aria-label={t(`${k}-এর ভাগ`, `${k}'s part`)} className={smallInput} />
                )}
                {mode === "ratio" && (
                  <input inputMode="decimal" value={weights[k] ?? "1"} onChange={(e) => setWeights({ ...weights, [k]: e.target.value })} aria-label={t(`${label(k)}-এর অনুপাত`, `${label(k)}'s ratio`)} className={`${smallInput} w-14`} />
                )}
                <span className={`font-num w-24 text-right text-sm font-bold ${shareOf(k) < 0 ? "text-rose-600" : k === ME ? "text-slate-900" : "text-amber-700"}`}>{money(shareOf(k))}</span>
              </li>
            ))}
          </ul>
          {meIn && mode !== "custom" && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">{t("অন্যদের ভাগ গোল করুন", "Round the others' parts")}</span>
              <div role="radiogroup" aria-label={t("গোল করা", "Rounding")} className={`${segBox} grid-cols-3`} onKeyDown={(e) => radioKeys(e)}>
                {([0, 5, 10] as RoundTo[]).map((r) => (
                  <button key={r} type="button" role="radio" aria-checked={roundTo === r} tabIndex={roundTo === r ? 0 : -1} onClick={() => setRoundTo(r)} className={`${seg(roundTo === r)} min-h-8 px-2.5`}>
                    {r === 0 ? t("না", "No") : money(r)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {hasTotal && people.length > 0 && !problem && (
          <section className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <h3 className="text-sm font-bold text-amber-800">{t("কে কাকে দেবে", "Who pays whom")}</h3>
            {transfers.length === 0 ? (
              <p className="text-xs text-slate-700">{t("সবাই নিজের ভাগ দিয়েছেন: কারও কাছে কিছু পাওনা নেই।", "Everyone paid their own part: nobody owes anything.")}</p>
            ) : (
              <ul className="space-y-1.5">
                {transfers.map((x, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    <span className={`min-w-0 flex-1 truncate ${x.from === ME || x.to === ME ? "font-bold text-slate-900" : "text-slate-700"}`}>
                      {label(x.from)} → {label(x.to)}
                    </span>
                    <span className="font-num font-bold text-slate-900">{money(x.amount)}</span>
                    {x.from !== ME && (
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await shareText(askText(x.from, title, note, totalValue, shareOf(x.from), transfers, payNote, label, t, mode === "items" ? itemsFor(x.from, keys, items) : [], lang));
                          if (r === "copied") toast(t("কপি হয়েছে", "Copied"));
                        }}
                        aria-label={t(`${x.from}-কে বার্তা পাঠান`, `Message ${x.from}`)}
                        className="rounded-lg p-1.5 text-amber-700 hover:bg-amber-100"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-amber-200 pt-2">
              <button type="button" onClick={() => setNoteSheet(true)} className="min-h-9 truncate text-left text-[11px] font-semibold text-amber-800">
                {payNote ? t(`আমাকে পাঠাতে: ${payNote}`, `To pay me: ${payNote}`) : t("+ আপনার bKash/Nagad নম্বর দিন", "+ Add your bKash/Nagad number")}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const r = await shareText(splitText(), "My Wallet");
                  if (r === "copied") toast(t("কপি হয়েছে, যেখানে চান পেস্ট করুন", "Copied: paste it wherever you like"));
                  else if (r === "failed") toast(t("শেয়ার করা যায়নি", "Couldn't share"));
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t("সবাইকে শেয়ার", "Share all")}
              </button>
            </div>
          </section>
        )}

        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("ভাগ করে সেভ করুন", "Split and save")}
        </button>
      </form>

      {splits.length > 0 && (
        <section>
          <h3 className="mb-1.5 px-1 text-xs font-bold text-slate-500">{t("আগের ভাগগুলো", "Past splits")}</h3>
          <div className={`${CARD} divide-y divide-slate-100`}>
            {splits.map((s) => {
              const owed = s.dues.filter((d) => d.direction === "lent");
              const open = owed.filter((d) => d.settled === false);
              return (
                <button key={s.id} type="button" onClick={() => setOpenPast(s.id)} className="block w-full bg-white px-4 py-3 text-left">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-bold text-slate-900">{s.title || t("বিল", "Bill")}</span>
                    <span className="font-num shrink-0 text-sm font-bold text-slate-900">{money(s.total)}</span>
                  </span>
                  <span className="mt-0.5 flex justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      {shortDate(s.date, lang)} · {t(`${bn(s.people.length, lang)} জন`, `${s.people.length} people`)}
                    </span>
                    {owed.length > 0 && (
                      <span className={open.length ? "font-semibold text-amber-700" : "font-semibold text-emerald-700"}>
                        {open.length ? t(`${bn(open.length, lang)} জন এখনো দেননি`, `${open.length} yet to pay`) : t("সবাই দিয়েছেন", "All paid")}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <p className="flex gap-2 rounded-2xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t(
          "আপনার ভাগ খরচে যায়। অন্যরা আপনাকে যা দেবে তা পাওনায়, আপনি যাকে দেবেন তা দেনায়: দুটোই বাকি ও পাওনা পাতায় থাকে। অন্য দুজনের মধ্যে দেনা-পাওনা শুধু দেখানো হয়, আপনার হিসাবে লেখা হয় না।",
          "Your part goes to expenses. What others owe you goes to money owed to you, what you owe to money you owe: both on the dues page. Payments between two others are shown, not written in your accounts.",
        )}
      </p>

      {picking && (
        <CategoryPicker
          kind="expense"
          category={validCategory}
          sub={sub}
          onClose={() => setPicking(false)}
          onDone={(c, s) => {
            setCategory(c);
            setSub(s);
            setPicking(false);
          }}
        />
      )}

      {groupSheet && <GroupSheet groups={groups} people={people.filter((p) => !isStandIn(p))} onClose={() => setGroupSheet(false)} />}
      {noteSheet && <PayNoteSheet note={payNote} onClose={() => setNoteSheet(false)} />}
      {openPast && (
        <PastSheet
          split={splits.find((s) => s.id === openPast)!}
          payNote={payNote}
          onClose={() => setOpenPast(null)}
          onForget={(s) =>
            confirm({
              title: t("তালিকা থেকে সরাবেন?", "Remove from the list?"),
              message: t("এই ভাগের পাওনা-দেনা আর খরচ যেমন আছে থাকবে, শুধু এই তালিকা থেকে সরবে।", "Its dues and expense stay as they are; it only leaves this list."),
              confirmLabel: t("হ্যাঁ, সরান", "Yes, remove"),
              onConfirm: async () => {
                setOpenPast(null);
                const r = await onlineOnly(t, () => forgetSplit(s.id));
                toast(r.message);
              },
            })
          }
        />
      )}
    </div>
  );
}

/** What is sent to one person: their part, whom they pay, and where to send it. */
function askText(key: string, title: string, note: string, total: number, share: number, transfers: Transfer[], payNote: string, label: (k: string) => string, t: T, had: HadItem[], lang: Lang) {
  const pays = transfers.filter((x) => x.from === key);
  const toMe = pays.some((x) => x.to === ME);
  return [
    t(`${key}, ${title.trim() || "বিল"}-এর হিসাব`, `${key}, the ${title.trim() || "bill"}`),
    ...(note.trim() ? [note.trim()] : []),
    ...hadLines(had, t, lang),
    t(`মোট ${money(total)} · আপনার ভাগ ${money(share)}`, `Total ${money(total)} · your part ${money(share)}`),
    ...pays.map((x) => (x.to === ME ? t(`👉 আমাকে দিন ${money(x.amount)}`, `👉 Please pay me ${money(x.amount)}`) : t(`👉 ${label(x.to)}-কে দিন ${money(x.amount)}`, `👉 Please pay ${label(x.to)} ${money(x.amount)}`))),
    ...(toMe && payNote ? [t(`পাঠাতে: ${payNote}`, `Send to: ${payNote}`)] : []),
    t("ধন্যবাদ!", "Thanks!"),
  ].join("\n");
}

/** Each thing a person had, a line each: "• বিরিয়ানি ৳ 600 (৩ জনে)". */
function hadLines(had: HadItem[], t: T, lang: Lang) {
  return had.map((h) => (h.with > 1 ? t(`• ${h.name} ${money(h.price)} (${bn(h.with, lang)} জনে)`, `• ${h.name} ${money(h.price)} (${h.with} sharing)`) : `• ${h.name} ${money(h.price)}`));
}

/** Keeps the names on the screen as a group, or deletes groups kept before. */
function GroupSheet({ groups, people, onClose }: { groups: Group[]; people: string[]; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <Sheet title={t("দল", "Groups")} onClose={onClose}>
      <div className="space-y-4 px-5 pb-5 pt-3">
        {people.length >= 2 && (
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return setError(t("দলের একটা নাম দিন।", "Name the group."));
              start(async () => {
                const r = await onlineOnly(t, () => saveSplitGroup({ name, people }));
                if (!r.ok) return setError(r.message);
                toast(r.message);
                onClose();
              });
            }}
            className="space-y-2"
          >
            <p className="text-xs text-slate-600">{people.join(", ")}</p>
            <input
              {...focusOnOpen()}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("যেমন: অফিসের লাঞ্চ, ফ্ল্যাটমেট", "e.g. Office lunch, flatmates")}
              aria-label={t("দলের নাম", "Group name")}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-hidden"
            />
            {error && (
              <p role="alert" className="text-xs font-semibold text-rose-600">
                {error}
              </p>
            )}
            <button type="submit" disabled={pending} className="min-h-11 w-full rounded-full bg-brand text-sm font-bold text-white disabled:opacity-60">
              {pending ? t("সেভ হচ্ছে…", "Saving…") : t("দল রাখুন", "Keep group")}
            </button>
          </form>
        )}
        {groups.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-100">
            {groups.map((g) => (
              <li key={g.id} className="flex items-center gap-2 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">{g.name}</span>
                  <span className="block truncate text-[11px] text-slate-500">
                    {bn(g.people.length, lang)} · {g.people.join(", ")}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    start(async () => {
                      const r = await onlineOnly(t, () => deleteSplitGroup(g.id));
                      toast(r.message);
                    })
                  }
                  aria-label={t(`${g.name} দল মুছুন`, `Delete group ${g.name}`)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** Where to send the user money: put in each message that asks for a share. */
function PayNoteSheet({ note, onClose }: { note: string; onClose: () => void }) {
  const t = useT();
  const { toast } = useAppUI();
  const [value, setValue] = useState(note);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <Sheet title={t("টাকা পাঠানোর নম্বর", "Where to pay you")} onClose={onClose}>
      <form
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await onlineOnly(t, () => savePayNote(value));
            if (!r.ok) return setError(r.message);
            toast(r.message);
            onClose();
          });
        }}
        className="space-y-2.5 px-5 pb-5 pt-3"
      >
        <p className="text-xs text-slate-600">{t("ভাগ চাওয়ার বার্তায় এটা বসবে।", "It goes into the messages that ask for a share.")}</p>
        <input
          {...focusOnOpen()}
          value={value}
          maxLength={120}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("যেমন: bKash 01XXXXXXXXX (ব্যক্তিগত)", "e.g. bKash 01XXXXXXXXX (personal)")}
          aria-label={t("টাকা পাঠানোর নম্বর", "Where to pay you")}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-hidden"
        />
        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="min-h-11 w-full rounded-full bg-brand text-sm font-bold text-white disabled:opacity-60">
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("সেভ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

/** A split from before: who had what, who paid back, and a reminder to those who haven't. */
function PastSheet({ split, payNote, onClose, onForget }: { split: PastSplit; payNote: string; onClose: () => void; onForget: (s: PastSplit) => void }) {
  const t = useT();
  const lang = useLang();
  const { toast } = useAppUI();
  const who = (p: { name: string; me: boolean }) => (p.me ? t("আমি", "Me") : p.name);
  const titleText = split.title || t("বিল", "Bill");
  // The items' names back as keys: the user as ME; those sharing, as when it was split.
  const asKey = (n: string) => (n === "" ? ME : n);
  const items: SplitItem[] = split.items.map((it, i) => ({ id: String(i), name: it.name, price: it.price, who: it.who.map(asKey) }));
  const sharing = split.people.filter((p) => !p.me || p.share > 0).map((p) => (p.me ? ME : p.name));
  const whoText = (who: string[]) => (who.length ? who.map((w) => (w === "" ? t("আমি", "Me") : w)).join(", ") : t("সবাই", "Everyone"));
  return (
    <Sheet title={titleText} onClose={onClose}>
      <div className="space-y-3 px-5 pb-5 pt-3">
        <p className="text-xs text-slate-600">
          {shortDate(split.date, lang)} · {t("মোট", "Total")} <span className="font-num font-bold text-slate-900">{money(split.total)}</span>
        </p>
        {split.note && <p className="whitespace-pre-line rounded-2xl bg-slate-50 px-3 py-2 text-sm text-slate-700">{split.note}</p>}
        <ul className={`${CARD} divide-y divide-slate-100`}>
          {split.people.map((p, i) => (
            <li key={i} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
              <span className="min-w-0 truncate font-semibold text-slate-800">{who(p)}</span>
              <span className="shrink-0 text-right">
                <span className="font-num block font-bold text-slate-900">{money(p.share)}</span>
                {p.paid > 0 && <span className="block text-[10px] text-slate-500">{t(`দিয়েছেন ${money(p.paid)}`, `paid ${money(p.paid)}`)}</span>}
              </span>
            </li>
          ))}
        </ul>
        {split.items.length > 0 && (
          <div>
            <h4 className="mb-1 px-1 text-xs font-bold text-slate-500">{t("কে কী নিয়েছিল", "Who had what")}</h4>
            <ul className={`${CARD} divide-y divide-slate-100`}>
              {split.items.map((it, i) => (
                <li key={i} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-slate-800">{it.name}</span>
                    <span className="block truncate text-[11px] text-slate-500">{whoText(it.who)}</span>
                  </span>
                  <span className="font-num shrink-0 font-bold text-slate-900">{money(it.price)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {split.dues.length > 0 && (
          <ul className="space-y-1.5">
            {split.dues.map((d, i) => (
              <li key={i} className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {d.direction === "lent" ? t(`${d.name} → আমি`, `${d.name} → me`) : t(`আমি → ${d.name}`, `Me → ${d.name}`)}
                  <span className="font-num ml-1 font-bold">{money(d.amount)}</span>
                </span>
                <span className={`shrink-0 text-[11px] font-bold ${d.settled ? "text-emerald-700" : d.settled === false ? "text-amber-700" : "text-slate-400"}`}>
                  {d.settled ? t("শোধ", "Paid") : d.settled === false ? t("বাকি", "Open") : t("মুছে গেছে", "Gone")}
                </span>
                {d.direction === "lent" && d.settled === false && (
                  <button
                    type="button"
                    onClick={async () => {
                      const text = [
                        t(`${d.name}, ${titleText} (${shortDate(split.date, lang)})-এর আপনার ভাগ ${money(d.amount)} এখনো বাকি।`, `${d.name}, your part of the ${titleText} (${shortDate(split.date, lang)}), ${money(d.amount)}, is still open.`),
                        ...hadLines(itemsFor(d.name, sharing, items), t, lang),
                        ...(payNote ? [t(`পাঠাতে: ${payNote}`, `Send to: ${payNote}`)] : []),
                        t("ধন্যবাদ!", "Thanks!"),
                      ].join("\n");
                      const r = await shareText(text);
                      if (r === "copied") toast(t("কপি হয়েছে", "Copied"));
                    }}
                    aria-label={t(`${d.name}-কে মনে করিয়ে দিন`, `Remind ${d.name}`)}
                    className="rounded-lg p-1.5 text-amber-700 hover:bg-amber-100"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {split.transfers.length > 0 && (
          <p className="text-[11px] text-slate-500">
            {t("অন্যদের মধ্যে: ", "Between others: ")}
            {split.transfers.map((x) => `${x.from} → ${x.to} ${money(x.amount)}`).join(" · ")}
          </p>
        )}
        <div className="flex gap-2">
          <Link href="/dues" className="flex min-h-11 flex-1 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-800">
            {t("বাকি ও পাওনায় দেখুন", "See in dues")}
          </Link>
          <button type="button" onClick={() => onForget(split)} className="min-h-11 rounded-full bg-rose-50 px-4 text-xs font-bold text-rose-600">
            {t("তালিকা থেকে সরান", "Remove")}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function SplitClient({ prefill, ...props }: Props) {
  // What a link handed over is not kept: only the screen's own figures are.
  useRememberScreen("split", props);
  return <SplitView {...props} prefill={prefill} key={prefill ? JSON.stringify(prefill) : "plain"} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function SplitRecall({ children }: { children: import("react").ReactNode }) {
  return (
    <Recall
      screen="split"
      fallback={children}
      // A screen kept by an older version has only today and known: the rest starts empty.
      view={(props: Pick<Props, "today" | "known"> & Partial<Props>) => <SplitView groups={[]} payNote="" splits={[]} ready {...props} prefill={null} />}
    />
  );
}
