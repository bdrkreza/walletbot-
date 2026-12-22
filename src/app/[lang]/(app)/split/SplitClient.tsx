"use client";

import { onlineOnly } from "@/lib/offline-run";
import { ArrowLeft, ChevronRight, Minus, Plus, Share2, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useAppUI, WalletChoice } from "@/components/AppUI";
import CategoryPicker from "@/components/CategoryPicker";
import CatIcon from "@/components/CatIcon";
import ContactButton from "@/components/ContactButton";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import { bn, money } from "@/lib/format";
import { isStandIn, standInName } from "@/lib/split-names";
import type { WalletId } from "@/lib/wallets";
import { splitBill } from "./actions";
import { focusOnOpen } from "@/lib/focus";
import { shareText } from "@/lib/share";
import { Recall, useRememberScreen } from "@/lib/remembered-screens";

/** One person, however their name was typed: "Rahim" and "rahim " are the same. */
const nameKey = (n: string) => n.trim().replace(/\s+/g, " ").toLowerCase();

/** A typed part in whole paisa, as the server counts it, so the parts add up the same on both sides. */
const toPaisa = (x: number | null) => (x !== null && Number.isFinite(x) ? Math.round(x * 100) / 100 : 0);

/** Equal parts in whole paisa; the paisa left over go to the first parts, so they add up exactly. */
function equalParts(total: number, n: number): number[] {
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => (base + (i < cents - base * n ? 1 : 0)) / 100);
}

function SplitView({ today, known }: { today: string; known: string[] }) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const router = useRouter();
  const { toast } = useAppUI();
  const [title, setTitle] = useState("");
  const [total, setTotal] = useState("");
  const [date, setDate] = useState(today);
  const [category, setCategory] = useState("খাবার");
  const [sub, setSub] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [wallet, setWallet] = useState<WalletId>("cash");
  const [walletOpen, setWalletOpen] = useState(false);
  const [people, setPeople] = useState<string[]>([]);
  const [name, setName] = useState("");
  const [meIn, setMeIn] = useState(true);
  const [equal, setEqual] = useState(true);
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const validCategory = catalog.names("expense").includes(category) ? category : "অন্যান্য";
  const totalValue = parseAmountInput(total);
  const hasTotal = totalValue !== null && Number.isFinite(totalValue) && totalValue > 0;

  // Everyone's part: me first (when I'm in), then each person.
  const shares: { mine: number; others: number[] } = (() => {
    if (!hasTotal || people.length === 0) return { mine: 0, others: people.map(() => 0) };
    if (equal) {
      const parts = equalParts(totalValue!, people.length + (meIn ? 1 : 0));
      return meIn ? { mine: parts[0], others: parts.slice(1) } : { mine: 0, others: parts };
    }
    const others = people.map((p) => toPaisa(parseAmountInput(custom[p] ?? "")));
    const rest = Math.round((totalValue! - others.reduce((s, x) => s + x, 0)) * 100) / 100;
    return { mine: rest, others };
  })();

  /** The split in a few lines, to send to the people in it. */
  function splitText() {
    return [
      `${title.trim() || t("বিল ভাগ", "Split bill")} · ${t("মোট", "Total")} ${money(totalValue ?? 0)}`,
      ...(meIn ? [`${t("আমার ভাগ", "My share")}: ${money(shares.mine)}`] : []),
      ...people.map((p, i) => `${p}: ${money(shares.others[i] ?? 0)}`),
    ].join("\n");
  }

  // People without a name: "বন্ধু ১", "বন্ধু ২" in the list, owed like anyone else.
  const standIns = people.filter(isStandIn).length;
  function addStandIn() {
    let n = 1;
    while (people.includes(standInName(n, lang))) n++;
    setPeople([...people, standInName(n, lang)]);
  }
  function removeStandIn() {
    const last = people.findLast(isStandIn);
    if (last) setPeople(people.filter((p) => p !== last));
  }

  function add(raw: string) {
    const n = raw.trim().replace(/\s+/g, " ").slice(0, 60);
    if (!n || people.some((p) => nameKey(p) === nameKey(n))) return setName("");
    setPeople([...people, n]);
    setName("");
  }

  /** Names ticked in the phone's contacts: added once each, up to the 30 a bill can hold. */
  function addMany(names: string[]) {
    const next = [...people];
    for (const n of names) {
      if (next.length >= 30) break;
      if (!next.some((p) => nameKey(p) === nameKey(n))) next.push(n);
    }
    setPeople(next);
  }

  /** A clean form for the next bill: after a save, coming back here starts fresh. */
  function reset() {
    setTitle("");
    setTotal("");
    setDate(today);
    setCategory("খাবার");
    setSub(null);
    setWallet("cash");
    setPeople([]);
    setName("");
    setMeIn(true);
    setEqual(true);
    setCustom({});
    setError("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim()) add(name);
    if (!hasTotal) return setError(t("মোট বিলের অঙ্ক দিন।", "Enter the bill total."));
    if (people.length === 0) return setError(t("যাদের সাথে ভাগ করবেন, তাদের নাম দিন, বা কতজন তা দিন।", "Add the people you're splitting with, or how many they are."));
    if (shares.mine < 0) return setError(t("অন্যদের ভাগ মোট বিলের চেয়ে বেশি হয়ে গেছে।", "Their parts add up to more than the total."));
    if (shares.others.some((x) => !(x > 0))) return setError(t("প্রত্যেকের ভাগের অঙ্ক দিন।", "Enter each person's part."));
    setError("");
    start(async () => {
      const res = await onlineOnly(
        t,
        () =>
          splitBill({
            title,
            total: totalValue!,
            date,
            category: validCategory,
            sub,
            wallet,
            mine: shares.mine,
            people: people.map((p, i) => ({ name: p, amount: shares.others[i] })),
          }),
      );
      // Not saved: everything typed stays, with the reason under the form.
      if (!res.ok) return setError(res.message);
      toast(res.warning ? `${res.message} · ⚠ ${res.warning}` : res.message);
      // The page stays alive in the background (Next keeps visited pages): without this, the
      // next visit would show this bill again.
      reset();
      router.push("/dues");
    });
  }

  const row = "flex w-full items-center gap-3 px-4 py-3.5 text-left";
  const rowLabel = "w-16 shrink-0 text-sm font-semibold text-slate-500";
  const seg = (on: boolean) => `rounded-[10px] px-4 py-1.5 text-xs font-bold transition ${on ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`;

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/dues" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("বাকি ও পাওনা", "Dues")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("বিল ভাগ করুন", "Split a bill")}</h2>
        <p className="text-xs text-slate-500">{t(
            "আপনি পুরো বিল দিয়েছেন: পুরো টাকা ওয়ালেট থেকে কাটবে। আপনার ভাগ খরচে, বাকিদের ভাগ পাওনায় যাবে; ফেরত পেলে ওয়ালেটে ফিরবে।",
            "You paid the whole bill from the wallet: your part goes to expenses, everyone else's to money owed to you, back in a wallet when they pay.",
          )}</p>
      </div>

      <form autoComplete="off" onSubmit={submit} className="space-y-4">
        <div className="flex items-baseline justify-center gap-1">
          <span className="font-num text-3xl font-extrabold text-slate-300">৳</span>
          <input
            {...focusOnOpen()}
            inputMode="decimal"
            aria-label={t("মোট বিল", "Bill total")}
            value={total}
            onChange={(e) => setTotal(e.target.value)}
            placeholder="0"
            size={Math.max(total.length, 1)}
            className="font-num min-w-[1ch] max-w-full bg-transparent text-center text-5xl font-extrabold text-slate-900 placeholder:text-slate-300 focus:outline-hidden"
          />
        </div>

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
          <WalletChoice label={t("দিলাম", "Paid from")} value={wallet} open={walletOpen} onOpen={setWalletOpen} onChange={setWallet} />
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
        </div>

        <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-100">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Users className="h-4 w-4 text-slate-400" /> {t("কার কার সাথে", "Split with")}
            </h3>
            <div className="flex rounded-xl bg-slate-100 p-0.5" role="group" aria-label={t("ভাগের ধরন", "How to split")}>
              <button type="button" aria-pressed={equal} onClick={() => setEqual(true)} className={seg(equal)}>
                {t("সমান", "Equal")}
              </button>
              <button type="button" aria-pressed={!equal} onClick={() => setEqual(false)} className={seg(!equal)}>
                {t("আলাদা", "Custom")}
              </button>
            </div>
          </div>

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
            <span className="min-w-0 flex-1 text-xs font-semibold text-slate-500">
              {t("নাম ছাড়া কতজন", "How many without names")}
            </span>
            <div className="flex items-center rounded-xl bg-slate-50 ring-1 ring-slate-200" role="group" aria-label={t("নাম ছাড়া কতজন", "How many without names")}>
              <button
                type="button"
                onClick={removeStandIn}
                disabled={standIns === 0}
                aria-label={t("একজন কম", "One fewer")}
                className="rounded-l-xl p-2 text-slate-600 hover:text-emerald-700 disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span aria-live="polite" className="font-num w-8 text-center text-sm font-bold text-slate-900">{bn(standIns, lang)}</span>
              <button
                type="button"
                onClick={addStandIn}
                disabled={people.length >= 30}
                aria-label={t("একজন বেশি", "One more")}
                className="rounded-r-xl p-2 text-slate-600 hover:text-emerald-700 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
          {known.some((k) => !people.some((p) => nameKey(p) === nameKey(k))) && (
            <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
              {known
                .filter((k) => !people.some((p) => nameKey(p) === nameKey(k)))
                .map((k) => (
                  <button key={k} type="button" onClick={() => add(k)} className="shrink-0 rounded-full bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-600 ring-1 ring-slate-200 hover:text-emerald-700 hover:ring-emerald-300">
                    + {k}
                  </button>
                ))}
            </div>
          )}

          <ul className="divide-y divide-slate-100">
            {equal && (
              <li className="flex items-center gap-2 py-2.5">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold text-slate-800">
                  <input type="checkbox" checked={meIn} onChange={(e) => setMeIn(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
                  {t("আমি (আমার ভাগ খরচে)", "Me (my part is an expense)")}
                </label>
                <span className="font-num text-sm font-bold text-slate-900">{meIn ? money(shares.mine) : "—"}</span>
              </li>
            )}
            {!equal && (
              <li className="flex items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1 text-sm font-semibold text-slate-800">{t("আমি (বাকিটা)", "Me (the rest)")}</span>
                <span className={`font-num text-sm font-bold ${shares.mine < 0 ? "text-rose-600" : "text-slate-900"}`}>{money(shares.mine)}</span>
              </li>
            )}
            {people.map((p, i) => (
              <li key={p} className="flex items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{p}</span>
                {equal ? (
                  <span className="font-num text-sm font-bold text-amber-700">{money(shares.others[i])}</span>
                ) : (
                  <input
                    inputMode="decimal"
                    value={custom[p] ?? ""}
                    onChange={(e) => setCustom({ ...custom, [p]: e.target.value })}
                    placeholder="0"
                    aria-label={t(`${p}-এর ভাগ`, `${p}'s part`)}
                    className="font-num w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-right text-sm font-bold focus:border-emerald-500 focus:outline-hidden"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setPeople(people.filter((x) => x !== p))}
                  aria-label={t(`${p} বাদ দিন`, `Remove ${p}`)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
          {people.length > 0 && hasTotal && (
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                {t(
                  `${bn(people.length)} জনের কাছে মোট ${money(shares.others.reduce((s, x) => s + (x > 0 ? x : 0), 0))} পাওনা হবে`,
                  `${people.length} ${people.length === 1 ? "person owes" : "people owe"} you ${money(shares.others.reduce((s, x) => s + (x > 0 ? x : 0), 0))} in all`,
                )}
              </p>
              {/* Who pays what, to the group's WhatsApp, say, before or after saving. */}
              <button
                type="button"
                onClick={async () => {
                  const result = await shareText(splitText(), "My Wallet");
                  if (result === "copied") toast(t("কপি হয়েছে, যেখানে চান পেস্ট করুন", "Copied: paste it wherever you like"));
                  else if (result === "failed") toast(t("শেয়ার করা যায়নি", "Couldn't share"));
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                {t("শেয়ার", "Share")}
              </button>
            </div>
          )}
        </section>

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
    </div>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function SplitClient(props: import("react").ComponentProps<typeof SplitView>) {
  useRememberScreen("split", props);
  return <SplitView {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function SplitRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="split" fallback={children} view={(props: import("react").ComponentProps<typeof SplitView>) => <SplitView {...props} />} />;
}
