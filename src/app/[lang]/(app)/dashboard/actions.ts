"use server";

import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { isDate } from "@/lib/format";
import { actionLang } from "@/lib/i18n-action";
import { tFor } from "@/lib/i18n";
import { generateText, ParseError } from "@/lib/parse";
import { getBudgets, getTransactionsBetween, type TxRow } from "@/lib/queries";
import { guardAi } from "@/lib/ai-guard";
import { createClient } from "@/lib/supabase/server";
import { walletLabel, walletMeta } from "@/lib/wallets";

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;

/** The period's figures in a compact form for the model: totals, categories, biggest entries. */
function digest(rows: TxRow[], lang: "bn" | "en") {
  const byCat = new Map<string, number>();
  const byWallet = new Map<string, number>();
  let income = 0;
  let expense = 0;
  for (const r of rows) {
    if (r.kind === "income") income += r.amount;
    else {
      expense += r.amount;
      byCat.set(nameIn(catOf(r), lang), (byCat.get(nameIn(catOf(r), lang)) ?? 0) + r.amount);
      const w = walletLabel(walletMeta(r.wallet), lang);
      byWallet.set(w, (byWallet.get(w) ?? 0) + r.amount);
    }
  }
  const top = [...rows]
    .filter((r) => r.kind === "expense")
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((r) => `${r.occurred_on} ${r.note || nameIn(catOf(r), lang)} ${r.amount}`);
  return {
    income,
    expense,
    entries: rows.length,
    expenseByCategory: Object.fromEntries([...byCat].sort((a, b) => b[1] - a[1])),
    expenseByWallet: Object.fromEntries(byWallet),
    biggestExpenses: top,
  };
}

/** A few plain-language observations about a period, compared with the same number of days before it. */
export async function summarizePeriod(start: string, end: string): Promise<{ ok: boolean; text: string }> {
  const lang = await actionLang();
  const t = tFor(lang);
  if (!isDate(start) || !isDate(end) || start > end || daysBetween(start, end) > 400) {
    return { ok: false, text: t("সময়টি ঠিক নয়।", "That period isn't valid.") };
  }
  const supabase = await createClient();
  const days = daysBetween(start, end);
  const prevStart = addDays(start, -days);
  const [rows, prevRows, budgets] = await Promise.all([
    getTransactionsBetween(supabase, start, addDays(end, 1)),
    getTransactionsBetween(supabase, prevStart, start),
    getBudgets(supabase),
  ]);
  if (rows.length === 0) return { ok: true, text: t("এই সময়ে কোনো হিসাব নেই, তাই বলার মতো কিছু নেই।", "There are no entries in this period, so nothing to say yet.") };

  // Each summary costs money with the AI provider: only allowed accounts, so many an hour.
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, text: t("আবার লগইন করুন।", "Please sign in again.") };
  const guard = await guardAi(supabase, auth.user, "summary");
  if (guard !== "ok") {
    return {
      ok: false,
      text:
        guard === "limited"
          ? t("আজ অনেকবার সারাংশ নেওয়া হয়েছে। একটু পরে আবার চেষ্টা করুন।", "You've asked for many summaries lately. Try again in a while.")
          : guard === "failed"
            ? t("এখন হয়নি। আবার লগইন করে বা একটু পরে চেষ্টা করুন।", "That didn't work. Log in again or try a little later.")
            : t("এই অ্যাকাউন্টে AI চালু নেই।", "AI isn't available for this account."),
    };
  }

  const facts = {
    period: { from: start, to: end, days },
    thisPeriod: digest(rows, lang),
    previousPeriod: { from: prevStart, to: addDays(start, -1), ...digest(prevRows, lang) },
    monthlyBudgets: Object.fromEntries(Object.entries(budgets).map(([k, v]) => [nameIn(k, lang), v])),
  };

  const system =
    lang === "en"
      ? "You are a friendly personal-finance helper in a Bangladeshi money-tracking app. From the figures given (amounts in taka), write 3 to 5 short bullet points: what stood out, how this period compares with the previous one, any budget at risk, and one practical tip. Use only the figures given; never invent numbers. Plain text, each bullet starting with '• '. No headings."
      : "তুমি একটি বাংলাদেশি হিসাব-রাখার অ্যাপের বন্ধুসুলভ আর্থিক সহকারী। দেওয়া হিসাব (টাকায়) দেখে ৩ থেকে ৫টি ছোট বুলেট পয়েন্ট লেখো: কী চোখে পড়ার মতো, আগের সময়ের তুলনায় কেমন, কোনো বাজেট ঝুঁকিতে কিনা, আর একটি কাজের পরামর্শ। শুধু দেওয়া সংখ্যা ব্যবহার করো, কোনো সংখ্যা বানাবে না। সহজ বাংলায়, প্রতিটি বুলেট '• ' দিয়ে শুরু। কোনো শিরোনাম নয়।";

  try {
    const text = await generateText(system, JSON.stringify(facts));
    return { ok: true, text: text.slice(0, 2000) };
  } catch (error) {
    const limited = error instanceof ParseError && error.code === "rate_limited";
    return {
      ok: false,
      text: limited
        ? t("AI এখন ব্যস্ত, একটু পরে আবার চেষ্টা করুন।", "The AI is busy right now. Try again in a bit.")
        : t("সারাংশ তৈরি করা গেল না। আবার চেষ্টা করুন।", "Couldn't write the summary. Please try again."),
    };
  }
}
