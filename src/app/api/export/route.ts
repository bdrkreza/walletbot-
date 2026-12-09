import { NextResponse, type NextRequest } from "next/server";
import { nameIn } from "@/lib/categories";
import { catOf } from "@/lib/category-stats";
import { getCatalog } from "@/lib/custom-categories";
import { currentMonth, isDate, monthRange, todayDhaka } from "@/lib/format";
import { actionLang } from "@/lib/i18n-action";
import { tFor } from "@/lib/i18n";
import { getTransactionsBetween, getTransfersBetween } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { filtersFrom, filterTransfers, filterTx } from "@/lib/tx-match";
import { walletLabel, walletMeta } from "@/lib/wallets";

/** Longest range exported at once, in days. */
const MAX_DAYS = 800;

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** One CSV field: quoted when it holds a comma, quote or line break; formula starts are neutralised. */
function field(value: string | number) {
  let s = String(value);
  // A spreadsheet would run a cell starting with = + - @ as a formula.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * The entries of a period as a CSV file that opens in Excel and Google Sheets, Bangla included.
 * Takes the search page's filters: from, to, q, kind, wallet, cat, min, max.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const [monthStart, monthEnd] = monthRange(currentMonth());
  let from = params.get("from");
  let to = params.get("to");
  if (!isDate(from)) from = monthStart;
  if (!isDate(to)) to = to === null && from === monthStart ? addDays(monthEnd, -1) : todayDhaka();
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -(MAX_DAYS - 1))) from = addDays(to, -(MAX_DAYS - 1));

  const lang = await actionLang();
  const t = tFor(lang);
  const [rows, transfers, catalog] = await Promise.all([
    getTransactionsBetween(supabase, from, addDays(to, 1)),
    getTransfersBetween(supabase, from, addDays(to, 1)),
    getCatalog(),
  ]);
  const f = filtersFrom((k) => params.get(k));
  const txs = filterTx(rows, f, catalog, lang);
  const moves = filterTransfers(transfers, f);

  const lines: (string | number)[][] = [
    [t("তারিখ", "Date"), t("ধরন", "Type"), t("খাত", "Category"), t("উপখাত", "Subcategory"), t("ওয়ালেট", "Wallet"), t("টাকা", "Amount"), t("নোট", "Note")],
  ];
  const all = [
    ...txs.map((r) => ({
      date: r.occurred_on,
      cells: [
        r.kind === "income" ? t("আয়", "Income") : t("ব্যয়", "Expense"),
        nameIn(catOf(r), lang),
        catalog.subName(catOf(r), r.sub, lang) ?? "",
        walletLabel(walletMeta(r.wallet), lang),
        r.kind === "income" ? r.amount : -r.amount,
        r.note ?? "",
      ],
    })),
    ...moves.map((x) => ({
      date: x.occurred_on,
      cells: [
        t("ট্রান্সফার", "Transfer"),
        "",
        "",
        `${walletLabel(walletMeta(x.from), lang)} → ${walletLabel(walletMeta(x.to), lang)}`,
        x.amount,
        x.note ?? "",
      ],
    })),
  ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const r of all) lines.push([r.date, ...r.cells]);

  let income = 0;
  let expense = 0;
  for (const r of txs) {
    if (r.kind === "income") income += r.amount;
    else expense += r.amount;
  }
  lines.push([]);
  lines.push(["", t("মোট আয়", "Total income"), "", "", "", income, ""]);
  lines.push(["", t("মোট ব্যয়", "Total expense"), "", "", "", -expense, ""]);
  lines.push(["", t("ব্যালেন্স", "Balance"), "", "", "", income - expense, ""]);

  // The byte order mark makes Excel read the file as UTF-8, so Bangla shows correctly.
  const csv = "\uFEFF" + lines.map((l) => l.map(field).join(",")).join("\r\n") + "\r\n";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-wallet_${from}_${to}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
