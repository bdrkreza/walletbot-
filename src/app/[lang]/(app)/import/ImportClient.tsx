"use client";

import { ArrowLeft, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useStableRouter } from "@/lib/stable-router";
import { useRef, useState } from "react";
import { useAppUI } from "@/components/AppUI";
import { useLang, useT } from "@/components/LangProvider";
import { buildRows, guessDateOrder, guessMapping, MAX_ROWS, parseCsv, type DateOrder, type Field, type Mapping } from "@/lib/csv-import";
import { bn, money, shortDate } from "@/lib/format";
import { WALLETS, walletLabel, type WalletId } from "@/lib/wallets";

/** Largest file read, in bytes. */
const MAX_BYTES = 5 * 1024 * 1024;

export default function ImportClient() {
  const t = useT();
  const lang = useLang();
  const router = useStableRouter();
  const { toast } = useAppUI();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [table, setTable] = useState<string[][]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [map, setMap] = useState<Mapping>({});
  const [order, setOrder] = useState<DateOrder>("dmy");
  const [positiveIsExpense, setPositiveIsExpense] = useState(true);
  const [wallet, setWallet] = useState<WalletId>("cash");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File) {
    setError("");
    if (file.size > MAX_BYTES) return setError(t("ফাইলটা অনেক বড় (৫ MB এর বেশি)", "The file is too big (over 5 MB)"));
    const rows = parseCsv(await file.text());
    if (rows.length === 0) return setError(t("ফাইলে কিছু পাওয়া যায়নি", "Nothing found in the file"));
    const guess = guessMapping(rows[0]);
    const header = guess.date !== undefined || guess.amount !== undefined || guess.debit !== undefined;
    const body = header ? rows.slice(1) : rows;
    setFileName(file.name);
    setTable(rows);
    setHasHeader(header);
    setMap(header ? guess : {});
    setOrder(guessDateOrder(body.slice(0, 200).map((r) => r[guess.date ?? 0] ?? "")));
  }

  const header = hasHeader ? table[0] : undefined;
  const body = hasHeader ? table.slice(1) : table;
  const width = table.reduce((m, r) => Math.max(m, r.length), 0);
  const columns = Array.from({ length: width }, (_, i) => header?.[i] || t(`কলাম ${bn(i + 1)}`, `Column ${i + 1}`));
  const ready = map.date !== undefined && (map.amount !== undefined || map.debit !== undefined || map.credit !== undefined);
  const result = ready ? buildRows(body, map, { order, positiveIsExpense }) : null;
  // Whether the file itself says which way money went; if not, the user says what a plain number is.
  const askSign = ready && map.type === undefined && map.debit === undefined && map.credit === undefined;
  const income = result?.rows.filter((r) => r.kind === "income").reduce((s, r) => s + r.amount, 0) ?? 0;
  const expense = result?.rows.filter((r) => r.kind === "expense").reduce((s, r) => s + r.amount, 0) ?? 0;

  async function run() {
    if (!result?.rows.length) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: result.rows, wallet }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && !data.added) {
        setError(t("ইমপোর্ট হয়নি। আবার চেষ্টা করুন।", "Couldn't import. Please try again."));
        return;
      }
      const dup = data.duplicates ? t(` · ${bn(data.duplicates)}টি আগেই ছিল, বাদ দেওয়া হয়েছে`, ` · ${data.duplicates} already there, skipped`) : "";
      toast(t(`${bn(data.added ?? 0)}টি হিসাব যোগ হয়েছে`, `${data.added ?? 0} entries added`) + dup);
      if (res.ok) router.push("/");
      else setError(t("সবগুলো যোগ হয়নি। বাকিগুলোর জন্য আবার চেষ্টা করুন।", "Not all were added. Try again for the rest."));
    } finally {
      setBusy(false);
    }
  }

  const FIELDS: [Field, string][] = [
    ["date", t("তারিখ *", "Date *")],
    ["amount", t("টাকা", "Amount")],
    ["debit", t("খরচ / ডেবিট কলাম", "Debit (money out)")],
    ["credit", t("জমা / ক্রেডিট কলাম", "Credit (money in)")],
    ["type", t("ধরন (আয়/ব্যয়)", "Type (income/expense)")],
    ["category", t("খাত", "Category")],
    ["sub", t("উপখাত", "Subcategory")],
    ["wallet", t("ওয়ালেট", "Wallet")],
    ["note", t("নোট / বিবরণ", "Note / description")],
  ];
  const select =
    "min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-emerald-500 focus:outline-hidden";

  return (
    <div className="space-y-4 px-4 pb-24 pt-3">
      <Link href="/account" className="-mb-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-emerald-700">
        <ArrowLeft className="h-3.5 w-3.5" /> {t("অ্যাকাউন্ট", "Account")}
      </Link>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t("CSV থেকে হিসাব আনুন", "Import from CSV")}</h2>
        <p className="text-xs text-slate-500">
          {t("অন্য অ্যাপের এক্সপোর্ট, ব্যাংক স্টেটমেন্ট বা এক্সেল শিট (CSV হিসেবে সেভ করা)", "Another app's export, a bank statement or a spreadsheet saved as CSV")}
        </p>
      </div>

      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="card-shadow flex w-full items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-4 text-left transition hover:border-emerald-400"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
          <FileSpreadsheet className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-slate-900">{fileName || t("CSV ফাইল বেছে নিন", "Choose a CSV file")}</span>
          <span className="block text-[11px] text-slate-500">
            {fileName ? t(`${bn(body.length)}টি সারি · বদলাতে চাপুন`, `${body.length} rows · tap to change`) : t("এই অ্যাপের CSV এক্সপোর্টও চলবে", "This app's own CSV export works too")}
          </span>
        </span>
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.tsv,.txt,text/csv,text/plain"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void pick(file);
        }}
      />

      {table.length > 0 && (
        <section className="card-shadow space-y-3 rounded-2xl border border-slate-900/6 bg-white p-4">
          <h3 className="text-sm font-bold text-slate-900">{t("কোন কলামে কী আছে", "What each column holds")}</h3>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} className="h-4 w-4 accent-emerald-600" />
            {t("প্রথম সারিতে কলামের নাম আছে", "The first row is column names")}
          </label>
          {FIELDS.map(([field, label]) => (
            <label key={field} className="flex items-center gap-2">
              <span className="w-32 shrink-0 text-xs font-semibold text-slate-500">{label}</span>
              <select
                value={map[field] ?? ""}
                onChange={(e) => setMap({ ...map, [field]: e.target.value === "" ? undefined : Number(e.target.value) })}
                className={select}
              >
                <option value="">{t("— নেই —", "— none —")}</option>
                {columns.map((c, i) => (
                  <option key={i} value={i}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="flex items-center gap-2">
            <span className="w-32 shrink-0 text-xs font-semibold text-slate-500">{t("তারিখের ধরন", "Date order")}</span>
            <select value={order} onChange={(e) => setOrder(e.target.value as DateOrder)} className={select}>
              <option value="dmy">{t("দিন/মাস/বছর (৩১/১২/২০২৬)", "Day/month/year (31/12/2026)")}</option>
              <option value="mdy">{t("মাস/দিন/বছর (১২/৩১/২০২৬)", "Month/day/year (12/31/2026)")}</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-32 shrink-0 text-xs font-semibold text-slate-500">{t("ওয়ালেট না থাকলে", "Wallet if none")}</span>
            <select value={wallet} onChange={(e) => setWallet(e.target.value as WalletId)} className={select}>
              {WALLETS.map((w) => (
                <option key={w.id} value={w.id}>
                  {walletLabel(w, lang)}
                </option>
              ))}
            </select>
          </label>
          {askSign && (
            <label className="flex items-center gap-2">
              <span className="w-32 shrink-0 text-xs font-semibold text-slate-500">{t("মাইনাস ছাড়া টাকা", "A plain amount is")}</span>
              <select value={positiveIsExpense ? "e" : "i"} onChange={(e) => setPositiveIsExpense(e.target.value === "e")} className={select}>
                <option value="e">{t("খরচ (মাইনাস হলেও খরচ)", "an expense")}</option>
                <option value="i">{t("আয় (মাইনাস হলে খরচ)", "income (minus means expense)")}</option>
              </select>
            </label>
          )}
          {!ready && <p className="text-xs font-semibold text-amber-700">{t("তারিখ আর টাকার কলাম বেছে দিন", "Choose the date and amount columns")}</p>}
        </section>
      )}

      {result && (
        <section className="card-shadow space-y-3 rounded-2xl border border-slate-900/6 bg-white p-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-bold text-slate-900">{t(`${bn(result.rows.length)}টি হিসাব পাওয়া গেছে`, `${result.rows.length} entries found`)}</h3>
            <span className="font-num text-[11px]">
              <span className="text-emerald-600">+{money(income)}</span> <span className="text-rose-600">-{money(expense)}</span>
            </span>
          </div>
          {(result.bad > 0 || result.skipped > 0) && (
            <p className="text-[11px] text-slate-500">
              {result.bad > 0 && t(`${bn(result.bad)}টি সারির তারিখ বা টাকা পড়া যায়নি, বাদ যাবে। `, `${result.bad} rows had no readable date or amount and are left out. `)}
              {result.skipped > 0 && t(`${bn(result.skipped)}টি ট্রান্সফার বাদ যাবে।`, `${result.skipped} transfers are left out.`)}
            </p>
          )}
          {body.length > MAX_ROWS && (
            <p className="text-[11px] font-semibold text-amber-700">{t(`একবারে প্রথম ${bn(MAX_ROWS)}টি নেওয়া হবে`, `Only the first ${MAX_ROWS} are taken at once`)}</p>
          )}
          <ul className="divide-y divide-slate-100">
            {result.rows.slice(0, 6).map((r, i) => (
              <li key={i} className="flex items-center gap-2 py-2 text-xs">
                <span className="w-16 shrink-0 text-slate-500">{shortDate(r.date, lang)}</span>
                <span className="min-w-0 flex-1 truncate text-slate-800">
                  {r.note || r.category || "—"}
                  {r.category && r.note && <span className="text-slate-400"> · {r.category}</span>}
                </span>
                <span className={`font-num shrink-0 font-bold ${r.kind === "income" ? "text-emerald-600" : "text-rose-600"}`}>
                  {r.kind === "income" ? "+" : "-"}
                  {money(r.amount)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-slate-500">
            {t(
              "খাতের নাম এই অ্যাপের খাতের সাথে মিললে সেখানে যাবে, না মিললে \"অন্যান্য\"-তে। আগেই আছে এমন হিসাব (একই দিন, টাকা আর নোট) আবার যোগ হবে না।",
              'Categories that match this app\'s go there, the rest to "Other". Entries already here (same day, amount and note) are not added again.',
            )}
          </p>
          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-600">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={busy || result.rows.length === 0}
            onClick={run}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            {busy ? t("যোগ হচ্ছে…", "Adding…") : t(`${bn(result.rows.length)}টি হিসাব যোগ করুন`, `Add ${result.rows.length} entries`)}
          </button>
        </section>
      )}
      {!result && error && (
        <p role="alert" className="text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
