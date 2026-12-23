"use client";

import { Recall, useRememberScreen } from "@/lib/remembered-screens";
import { ArrowLeft, Check, ChevronRight, Landmark, Pencil, Plus, Scale, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useAppUI, WalletChoice } from "@/components/AppUI";
import CategoryPicker from "@/components/CategoryPicker";
import CatIcon from "@/components/CatIcon";
import { useCatalog } from "@/components/CatalogProvider";
import { useLang, useT } from "@/components/LangProvider";
import { Sheet } from "@/components/Sheet";
import { parseAmountInput } from "@/lib/budget";
import { nameIn } from "@/lib/categories";
import { bn, money, shortDate } from "@/lib/format";
import { isFinished, nextDue, remaining, type Installment } from "@/lib/installments";
import { walletLabel, walletMeta, type WalletId } from "@/lib/wallets";
import { runOrKeep } from "@/lib/offline-run";
import { focusOnOpen } from "@/lib/focus";
import { useWaitingItems } from "@/components/use-waiting-items";
import { applyInstallments } from "@/lib/waiting-apply";

function EmiView({ items, missing, today }: { items: Installment[]; missing: boolean; today: string }) {
  const t = useT();
  const lang = useLang();
  const { toast, confirm } = useAppUI();
  const [editing, setEditing] = useState<Installment | "new" | null>(null);
  const [paying, setPaying] = useState<Installment | null>(null);

  const open = items.filter((x) => !isFinished(x));
  const done = items.filter(isFinished);
  const owed = open.reduce((s, x) => s + remaining(x), 0);
  const perMonth = open.reduce((s, x) => s + x.monthly, 0);

  function remove(x: Installment) {
    confirm({
      title: t("কিস্তি মুছবেন?", "Delete this installment?"),
      message: t(`"${x.name}" এর হিসাব মুছে যাবে। আগে দেওয়া কিস্তিগুলো খরচে থেকে যাবে।`, `"${x.name}" will be deleted. Installments already paid stay as expenses.`),
      confirmLabel: t("হ্যাঁ, মুছুন", "Yes, delete"),
      onConfirm: async () => toast((await runOrKeep("deleteInstallment", [x.id], t, { done: t("মুছে ফেলা হয়েছে", "Deleted"), label: t(`মুছবে · ${x.name}`, `To delete · ${x.name}`) })).message),
    });
  }

  const card = (x: Installment) => {
    const due = nextDue(x);
    const late = due !== null && due < today;
    const dueToday = due === today;
    const pct = (x.paidCount / x.months) * 100;
    return (
      <article key={x.id} className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-4">
        <div className="flex items-start gap-3">
          <CatIcon name={x.category} size="lg" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-bold text-slate-900">{x.name}</h3>
            <p className="font-num text-[11px] text-slate-500">
              {t(`মাসে ${money(x.monthly)} · ${bn(x.months)} মাস`, `${money(x.monthly)} a month · ${x.months} months`)} · {walletLabel(walletMeta(x.wallet), lang)}
            </p>
          </div>
          <span className="font-num shrink-0 text-sm font-extrabold text-slate-900">
            {bn(x.paidCount, lang)}/{bn(x.months, lang)}
          </span>
        </div>

        <div
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={x.paidCount}
          aria-valuemin={0}
          aria-valuemax={x.months}
          aria-label={x.name}
        >
          <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
        </div>

        <p className="mt-2 text-[11px] text-slate-500">
          {due === null ? (
            t(`সব কিস্তি শেষ · মোট দেওয়া ${money(x.paidAmount)}`, `All paid · ${money(x.paidAmount)} in all`)
          ) : (
            <>
              <span className={late ? "font-bold text-rose-600" : dueToday ? "font-bold text-amber-700" : ""}>
                {late
                  ? t(`${shortDate(due, lang)} এর কিস্তি বাকি`, `Overdue since ${shortDate(due, lang)}`)
                  : dueToday
                    ? t("আজ কিস্তির দিন", "Due today")
                    : t(`পরের কিস্তি ${shortDate(due, lang)}`, `Next due ${shortDate(due, lang)}`)}
              </span>
              {t(` · আরও ${money(remaining(x))} বাকি`, ` · ${money(remaining(x))} to go`)}
            </>
          )}
        </p>

        <div className="mt-3 flex items-center gap-2">
          {due !== null && (
            <button
              type="button"
              onClick={() => setPaying(x)}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Check className="h-3.5 w-3.5" /> {t("কিস্তি দিলাম", "Paid this one")}
            </button>
          )}
          <button type="button" onClick={() => setEditing(x)} aria-label={t("এডিট", "Edit")} className="ml-auto rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <Pencil className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => remove(x)} aria-label={t("মুছুন", "Delete")} className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("হোম", "Home")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("কিস্তি (EMI)", "Installments (EMI)")}</h2>
        <p className="text-xs text-slate-500">{t("লোন, ফোন, ফ্রিজ: কয়টা দিলেন, কত বাকি", "Loans, a phone, a fridge: what's paid and what's left")}</p>
      </div>

      {/* Before taking one: what each offer really costs (/emi/compare). */}
      <Link href="/emi/compare" className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700" aria-hidden="true">
          <Scale className="h-4.5 w-4.5" />
        </span>
        <span className="min-w-0 flex-1 text-xs font-bold text-sky-900">
          {t("লোনের অফার তুলনা", "Compare loan offers")}
          <span className="block text-[11px] font-normal text-sky-800">{t("ফ্ল্যাট সুদে আসলে কত পড়ে, কোনটা সস্তা", "What a flat rate really costs, and which is cheapest")}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-sky-400" />
      </Link>

      {missing && (
        <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
          {t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.")}
        </p>
      )}

      {open.length > 0 && (
        <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-emerald-600 via-emerald-700 to-teal-800 p-5 text-white shadow-lg shadow-emerald-700/20">
          <div className="hero-pattern pointer-events-none absolute inset-0" />
          <div className="relative">
            <span className="text-xs font-medium text-emerald-100">{t("মোট বাকি", "Still to pay")}</span>
            <p className="font-num text-3xl font-extrabold">{money(owed)}</p>
            <p className="font-num mt-1 text-xs text-emerald-100">{t(`প্রতি মাসে ${money(perMonth)} কিস্তি`, `${money(perMonth)} a month in installments`)}</p>
          </div>
        </section>
      )}

      {items.length === 0 ? (
        <div className="card-shadow rounded-3xl border border-slate-900/6 bg-white p-8 text-center">
          <Landmark className="mx-auto mb-2 h-9 w-9 text-slate-300" />
          <p className="text-xs font-bold text-slate-700">{t("কোনো কিস্তি নেই", "No installments")}</p>
          <p className="mt-0.5 text-[11px] text-slate-400">{t("যেমন: ফোন, মাসে ৳৩,০০০ করে ১২ মাস", "For example: a phone, ৳3,000 a month for 12 months")}</p>
        </div>
      ) : (
        <>
          {open.map(card)}
          {done.length > 0 && (
            <>
              <h3 className="px-1 pt-2 text-xs font-bold uppercase tracking-wider text-slate-500">{t("শেষ হয়েছে", "Finished")}</h3>
              {done.map(card)}
            </>
          )}
        </>
      )}

      <div className="pointer-events-none sticky bottom-4 z-10 flex justify-end">
        <button
          type="button"
          disabled={missing}
          onClick={() => setEditing("new")}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
        >
          <Plus className="h-5 w-5" strokeWidth={2.5} />
          {t("নতুন কিস্তি", "New installment")}
        </button>
      </div>

      {editing && (
        <InstallmentSheet
          item={editing === "new" ? null : editing}
          today={today}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null);
            toast(m);
          }}
        />
      )}
      {paying && (
        <PaySheet
          item={paying}
          today={today}
          onClose={() => setPaying(null)}
          onSaved={(m) => {
            setPaying(null);
            toast(m);
          }}
        />
      )}
    </div>
  );
}

function InstallmentSheet({ item, today, onClose, onSaved }: { item: Installment | null; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const lang = useLang();
  const catalog = useCatalog();
  const [name, setName] = useState(item?.name ?? "");
  const [monthly, setMonthly] = useState(item ? String(item.monthly) : "");
  const [months, setMonths] = useState(item ? String(item.months) : "12");
  const [paidCount, setPaidCount] = useState(item ? String(item.paidCount) : "0");
  const [startMonth, setStartMonth] = useState(item?.startMonth ?? today.slice(0, 7));
  const [day, setDay] = useState(item?.day ?? Number(today.slice(8, 10)));
  // A new installment is a loan being repaid, unless the user picks what it bought.
  const [category, setCategory] = useState(item?.category ?? "ঋণ পরিশোধ");
  const [sub, setSub] = useState<string | null>(item?.sub ?? null);
  const [picking, setPicking] = useState(false);
  const [wallet, setWallet] = useState<WalletId>(item?.wallet ?? "cash");
  const [walletOpen, setWalletOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const validCategory = catalog.names("expense").includes(category) ? category : "অন্যান্য";
  const monthlyValue = parseAmountInput(monthly);
  const monthsValue = Number(parseAmountInput(months));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (monthlyValue === null || !Number.isFinite(monthlyValue) || monthlyValue <= 0) return setError(t("মাসিক কিস্তির অঙ্ক দিন।", "Enter the monthly amount."));
    const paid = Number(parseAmountInput(paidCount) ?? 0);
    setError("");
    start(async () => {
      const res = await runOrKeep(
        "saveInstallment",
        [{ id: item?.id, name, monthly: monthlyValue, months: monthsValue, paidCount: paid, startMonth, day, category: validCategory, sub, wallet }],
        t,
        { label: item ? t(`কিস্তি বদল · ${name}`, `Installment change · ${name}`) : t(`নতুন কিস্তি · ${name}`, `New installment · ${name}`), amount: monthlyValue },
      );
      if (res.ok) onSaved(res.message);
      else setError(res.message);
    });
  }

  const row = "flex w-full items-center gap-3 px-4 py-3.5 text-left";
  const rowLabel = "w-24 shrink-0 text-sm font-semibold text-slate-500";
  const inputRight = "font-num min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 placeholder:text-slate-300 focus:outline-hidden";

  return (
    <Sheet
      title={item ? t("কিস্তি বদলান", "Edit installment") : t("নতুন কিস্তি", "New installment")}
      onClose={onClose}
      overlay={
        picking && (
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
        )
      }
    >
      <form autoComplete="off" onSubmit={submit} className="space-y-4 bg-slate-50 px-4 pb-6 pt-4">
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-100">
          <label className={row}>
            <span className={rowLabel}>{t("কিসের", "What for")}</span>
            <input
              {...focusOnOpen(!item)}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("যেমন: ফোনের কিস্তি", "e.g. Phone EMI")}
              className="min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-hidden"
            />
          </label>
          <label className={row}>
            <span className={rowLabel}>{t("মাসে কত", "Per month")}</span>
            <input inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="3000" className={inputRight} />
          </label>
          <label className={row}>
            <span className={rowLabel}>{t("কয় মাস", "Months")}</span>
            <input inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value)} placeholder="12" className={inputRight} />
          </label>
          <label className={row}>
            <span className={rowLabel}>{t("আগেই দিয়েছি", "Already paid")}</span>
            <input inputMode="numeric" value={paidCount} onChange={(e) => setPaidCount(e.target.value)} placeholder="0" className={inputRight} />
          </label>
          <label className={row}>
            <span className={rowLabel}>{t("প্রথম কিস্তি", "First one")}</span>
            <input type="month" value={startMonth} onChange={(e) => e.target.value && setStartMonth(e.target.value)} className={inputRight} />
          </label>
          <label className={row}>
            <span className={rowLabel}>{t("তারিখ", "Day")}</span>
            <select value={day} onChange={(e) => setDay(Number(e.target.value))} className="min-w-0 flex-1 bg-transparent text-right text-sm font-bold text-slate-900 focus:outline-hidden">
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  {t(`প্রতি মাসের ${bn(d)} তারিখ`, `Day ${d} of each month`)}
                </option>
              ))}
            </select>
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
          <WalletChoice label={t("ওয়ালেট", "Wallet")} value={wallet} open={walletOpen} onOpen={setWalletOpen} onChange={setWallet} />
        </div>

        {monthlyValue !== null && monthlyValue > 0 && monthsValue > 0 && (
          <p className="text-center text-xs text-slate-500">
            {t(`মোট ${money(monthlyValue * monthsValue)}`, `${money(monthlyValue * monthsValue)} in all`)}
          </p>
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
          {pending ? t("সংরক্ষণ হচ্ছে…", "Saving…") : t("সংরক্ষণ করুন", "Save")}
        </button>
      </form>
    </Sheet>
  );
}

function PaySheet({ item, today, onClose, onSaved }: { item: Installment; today: string; onClose: () => void; onSaved: (m: string) => void }) {
  const t = useT();
  const [amount, setAmount] = useState(String(item.monthly));
  const [date, setDate] = useState(today);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const n = item.paidCount + 1;

  return (
    <Sheet title={t(`${item.name}: কিস্তি ${bn(n)}/${bn(item.months)}`, `${item.name}: installment ${n}/${item.months}`)} onClose={onClose} tall={false}>
      <form autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          const value = parseAmountInput(amount);
          if (value === null || !Number.isFinite(value) || value <= 0) return setError(t("টাকার পরিমাণ দিন।", "Enter an amount."));
          start(async () => {
            // Kept with how many are paid as this phone shows it (those already waiting laid over
            // it, components/use-waiting-items), so it is paid once, and only as that one.
            const seen = item.paidCount;
            const res = await runOrKeep("payInstallment", [item.id, value, date], t, {
              label: t(`কিস্তি ${bn(seen + 1)}/${bn(item.months)} · ${item.name}`, `Installment ${seen + 1}/${item.months} · ${item.name}`),
              done:
                seen + 1 >= item.months
                  ? t("শেষ কিস্তি দেওয়া হলো! ঋণমুক্ত 🎉", "Last installment paid! All done 🎉")
                  : t(`কিস্তি ${bn(seen + 1)}/${bn(item.months)} খরচে যোগ হয়েছে`, `Installment ${seen + 1}/${item.months} added as an expense`),
              amount: value,
              offlineArgs: [item.id, value, date, seen],
            });
            if (res.ok) onSaved(res.message);
            else setError(res.message);
          });
        }}
        className="space-y-3 p-5"
      >
        <div className="flex items-baseline justify-center gap-1">
          <span className="font-num text-3xl font-extrabold text-slate-300">৳</span>
          <input
            inputMode="decimal"
            aria-label={t("টাকার পরিমাণ", "Amount")}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            size={Math.max(amount.length, 1)}
            className="font-num min-w-[1ch] bg-transparent text-center text-5xl font-extrabold text-slate-900 focus:outline-hidden"
          />
        </div>
        <label className="block text-xs font-bold text-slate-700">
          {t("কবে দিলেন", "Paid on")}
          <input
            type="date"
            value={date}
            max={today}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500/30"
          />
        </label>
        <p className="text-center text-[11px] text-slate-500">{t("এটি খরচ হিসেবেও যোগ হবে।", "This is also added as an expense.")}</p>
        {error && (
          <p role="alert" className="text-center text-xs font-semibold text-rose-600">
            {error}
          </p>
        )}
        <button type="submit" disabled={pending} className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60">
          {pending ? t("সেভ হচ্ছে…", "Saving…") : t("কিস্তি দিলাম", "Paid this one")}
        </button>
      </form>
    </Sheet>
  );
}

/** The screen, keeping what it shows so it opens at once next time (lib/remembered-screens). */
export default function EmiClient(props: import("react").ComponentProps<typeof EmiView>) {
  useRememberScreen("emi", props);
  return <EmiShown {...props} />;
}

/** In place of the loading shape: this screen as it was last shown, until the fresh one is in. */
export function EmiRecall({ children }: { children: import("react").ReactNode }) {
  return <Recall screen="emi" fallback={children} view={(props: import("react").ComponentProps<typeof EmiView>) => <EmiShown {...props} />} />;
}

/** With what waits on this phone to be sent laid over it, so a change shows the moment it is made. */
function EmiShown(props: import("react").ComponentProps<typeof EmiView>) {
  return <EmiView {...useWaitingItems(props, applyInstallments)} />;
}
