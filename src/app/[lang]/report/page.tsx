import type { Metadata } from "next";
import { Suspense } from "react";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { getCatalog } from "@/lib/custom-categories";
import { currentMonth, isMonth, money, monthLabel, monthRange, shortDate } from "@/lib/format";
import { getLang } from "@/lib/i18n-server";
import { tFor } from "@/lib/i18n";
import { getTransactions, getTransfersBetween } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { WALLETS, walletLabel, walletMeta } from "@/lib/wallets";
import AppLock from "@/components/AppLock";
import { IncomeGate } from "@/components/PrivateIncome";
import PrintBar from "./PrintButton";

type Params = Promise<{ m?: string }>;

export const metadata: Metadata = { title: "My Wallet · Report" };

/** A month's statement laid out for paper: the browser's print dialog saves it as a PDF. */
export default function ReportPage({ searchParams }: { searchParams: Params }) {
  return (
    <>
      <Suspense fallback={null}>
        <Report searchParams={searchParams} />
      </Suspense>
      <AppLock fullPage />
    </>
  );
}

async function Report({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  const supabase = await createClient();
  const lang = await getLang();
  const t = tFor(lang);
  const month = isMonth(m) ? m : currentMonth();
  const [rows, transfers, catalog] = await Promise.all([
    getTransactions(supabase, month),
    getTransfersBetween(supabase, ...monthRange(month)),
    getCatalog(),
  ]);

  let income = 0;
  let expense = 0;
  const byCat = new Map<string, { kind: "income" | "expense"; total: number; count: number }>();
  const byWallet = new Map<string, number>();
  for (const r of rows) {
    if (r.kind === "income") income += r.amount;
    else expense += r.amount;
    const c = byCat.get(catOf(r)) ?? { kind: r.kind, total: 0, count: 0 };
    c.total += r.amount;
    c.count++;
    byCat.set(catOf(r), c);
    byWallet.set(r.wallet, (byWallet.get(r.wallet) ?? 0) + (r.kind === "income" ? r.amount : -r.amount));
  }
  for (const x of transfers) {
    byWallet.set(x.from, (byWallet.get(x.from) ?? 0) - x.amount);
    byWallet.set(x.to, (byWallet.get(x.to) ?? 0) + x.amount);
  }
  const cats = (kind: "income" | "expense") =>
    [...byCat.entries()].filter(([, c]) => c.kind === kind).sort((a, b) => b[1].total - a[1].total);
  const sorted = [...rows].sort((a, b) => (a.occurred_on < b.occurred_on ? -1 : 1));
  // The month in a few lines, for the share button: what fits in a WhatsApp message.
  const spent = cats("expense");
  const summary = [
    `My Wallet · ${monthLabel(month, lang)}`,
    `${t("মোট আয়", "Total income")}: ${money(income)}`,
    `${t("মোট ব্যয়", "Total expense")}: ${money(expense)}`,
    `${t("ব্যালেন্স", "Balance")}: ${money(income - expense)}`,
    ...(spent.length
      ? ["", `${t("খাত অনুযায়ী ব্যয়", "Spending by category")}:`, ...spent.slice(0, 8).map(([name, c]) => `• ${nameIn(name, lang)}: ${money(c.total)}`)]
      : []),
  ].join("\n");

  const th = "border-b border-slate-300 py-1.5 text-left text-xs font-bold text-slate-600";
  const td = "border-b border-slate-100 py-1.5 text-sm";

  return (
    <main className="mx-auto max-w-3xl bg-white p-6 text-slate-900 print:max-w-none print:p-0">
      {/* The statement is income from top to bottom: with "আয় গোপন" on it is asked for first. */}
      <IncomeGate>
      <PrintBar back={month === currentMonth() ? "/" : `/?m=${month}`} summary={summary} />

      <header className="mb-6 flex items-end justify-between border-b-2 border-emerald-700 pb-3">
        <div>
          <h1 className="text-2xl font-extrabold text-emerald-800">My Wallet</h1>
          <p className="text-sm text-slate-600">{t("মাসিক হিসাব বিবরণী", "Monthly statement")}</p>
        </div>
        <p className="text-lg font-bold">{monthLabel(month, lang)}</p>
      </header>

      <section className="mb-6 grid grid-cols-3 gap-3">
        {[
          [t("মোট আয়", "Total income"), income, "text-emerald-700"],
          [t("মোট ব্যয়", "Total expense"), expense, "text-rose-700"],
          [t("ব্যালেন্স", "Balance"), income - expense, "text-slate-900"],
        ].map(([label, value, tone]) => (
          <div key={label as string} className="rounded-xl border border-slate-200 p-3">
            <p className="text-xs font-semibold text-slate-500">{label}</p>
            <p className={`font-num text-xl font-extrabold ${tone}`}>{money(value as number)}</p>
          </div>
        ))}
      </section>

      <div className="mb-6 grid grid-cols-2 gap-6 print:break-inside-avoid">
        {(["expense", "income"] as const).map((kind) => (
          <section key={kind}>
            <h2 className="mb-2 text-sm font-bold">{kind === "expense" ? t("খাত অনুযায়ী ব্যয়", "Spending by category") : t("খাত অনুযায়ী আয়", "Income by category")}</h2>
            <table className="w-full">
              <tbody>
                {cats(kind).map(([name, c]) => (
                  <tr key={name}>
                    <td className={td}>{nameIn(name, lang)}</td>
                    <td className={`${td} font-num text-right`}>{money(c.total)}</td>
                    <td className={`${td} font-num w-12 text-right text-xs text-slate-500`}>
                      {(kind === "expense" ? expense : income) > 0 ? `${Math.round((c.total / (kind === "expense" ? expense : income)) * 100)}%` : ""}
                    </td>
                  </tr>
                ))}
                {cats(kind).length === 0 && (
                  <tr>
                    <td className={`${td} text-slate-400`}>—</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        ))}
      </div>

      <section className="mb-6 print:break-inside-avoid">
        <h2 className="mb-2 text-sm font-bold">{t("ওয়ালেট অনুযায়ী (এ মাসের আসা-যাওয়া)", "By wallet (this month's in and out)")}</h2>
        <div className="grid grid-cols-4 gap-2">
          {WALLETS.map((w) => (
            <div key={w.id} className="rounded-lg border border-slate-200 p-2">
              <p className="text-xs text-slate-500">{walletLabel(w, lang)}</p>
              <p className="font-num text-sm font-bold">{money(byWallet.get(w.id) ?? 0)}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-bold">{t("সব লেনদেন", "All transactions")}</h2>
        <table className="w-full">
          <thead>
            <tr>
              <th className={th}>{t("তারিখ", "Date")}</th>
              <th className={th}>{t("বিবরণ", "Details")}</th>
              <th className={th}>{t("খাত", "Category")}</th>
              <th className={th}>{t("ওয়ালেট", "Wallet")}</th>
              <th className={`${th} text-right`}>{t("টাকা", "Amount")}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id} className="print:break-inside-avoid">
                <td className={`${td} font-num whitespace-nowrap`}>{shortDate(r.occurred_on, lang)}</td>
                <td className={td}>{r.note || catalog.subName(catOf(r), r.sub, lang) || nameIn(catOf(r), lang)}</td>
                <td className={`${td} text-slate-600`}>{nameIn(catOf(r), lang)}</td>
                <td className={`${td} text-slate-600`}>{walletLabel(walletMeta(r.wallet), lang)}</td>
                <td className={`${td} font-num text-right font-semibold ${r.kind === "income" ? "text-emerald-700" : "text-rose-700"}`}>
                  {r.kind === "income" ? "+" : "-"}
                  {money(r.amount)}
                </td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={5} className={`${td} text-center text-slate-400`}>
                  {t("এ মাসে কোনো লেনদেন নেই", "No transactions this month")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <p className="mt-8 text-center text-xs text-slate-400">My Wallet · {t("কথা বলেই হিসাব রাখুন", "Keep your accounts just by talking")}</p>
      </IncomeGate>
    </main>
  );
}
