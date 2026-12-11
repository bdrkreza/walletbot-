/**
 * Reading a CSV file from another money app, a bank statement or this app's own export
 * into entries. Runs in the browser; the server checks every row again (app/api/import).
 */

export type Field = "date" | "amount" | "type" | "category" | "sub" | "wallet" | "note" | "debit" | "credit";
export type Mapping = Partial<Record<Field, number>>;
export type DateOrder = "ymd" | "dmy" | "mdy";

export interface ImportRow {
  date: string;
  kind: "expense" | "income";
  amount: number;
  category: string;
  sub: string;
  wallet: string;
  note: string;
}

/** Most rows taken in one import. */
export const MAX_ROWS = 10_000;

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const ascii = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/** The rows of a CSV (or semicolon / tab separated) file; quoted fields may hold separators and line breaks. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const counts = [",", ";", "\t"].map((d) => [d, firstLine.split(d).length] as const);
  const sep = counts.sort((a, b) => b[1] - a[1])[0][0];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  // This app's export guards formula starts with a leading ' ; take it off again.
  return rows.map((r) => r.map((x) => x.trim().replace(/^'(?=[=+\-@])/, ""))).filter((r) => r.some((x) => x !== ""));
}

/** Header words for each field, in English, Bangla and from common apps' exports. */
const HEADERS: [Field, RegExp][] = [
  ["date", /^(date|তারিখ|day|time|transaction date|posting date|value date|দিন)$/i],
  ["amount", /^(amount|টাকা|পরিমাণ|value|sum|amt|amount \(bdt\)|bdt|tk)$/i],
  ["debit", /^(debit|withdrawal|withdrawals|dr|out|expense amount|খরচ|ডেবিট)$/i],
  ["credit", /^(credit|deposit|deposits|cr|in|income amount|জমা|ক্রেডিট)$/i],
  ["type", /^(type|ধরন|kind|transaction type|income\/expense|in\/out)$/i],
  ["category", /^(category|খাত|category name|ক্যাটাগরি)$/i],
  ["sub", /^(subcategory|sub category|sub-category|উপখাত|ধরন \(উপখাত\))$/i],
  ["wallet", /^(wallet|ওয়ালেট|account|payment method|method|source|from account)$/i],
  ["note", /^(note|notes|নোট|description|memo|details|remarks|narration|particulars|বিবরণ|title|payee)$/i],
];

/** Which column holds which field, guessed from the header row. */
export function guessMapping(header: string[]): Mapping {
  const map: Mapping = {};
  header.forEach((h, i) => {
    const name = h.trim();
    for (const [field, re] of HEADERS) {
      if (map[field] === undefined && re.test(name)) {
        map[field] = i;
        break;
      }
    }
  });
  return map;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const valid = (y: number, m: number, d: number) => {
  if (!(y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso ? iso : null;
};

/** A date in any of the usual ways of writing it, as YYYY-MM-DD; null when it is not one. */
export function toDate(raw: string, order: DateOrder): string | null {
  const s = ascii(raw).trim().toLowerCase();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return order === "mdy" ? valid(y, +m[1], +m[2]) : valid(y, +m[2], +m[1]);
  }
  // "10 Dec 2026", "Dec 10, 2026", "10-Dec-26"
  m = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s,-]+(\d{2,4})/.exec(s);
  if (m && MONTHS.includes(m[2])) return valid(m[3].length === 2 ? 2000 + +m[3] : +m[3], MONTHS.indexOf(m[2]) + 1, +m[1]);
  m = /^([a-z]{3})[a-z]*\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (m && MONTHS.includes(m[1])) return valid(+m[3], MONTHS.indexOf(m[1]) + 1, +m[2]);
  return null;
}

/** Which order day and month are written in, judged from the dates themselves. */
export function guessDateOrder(samples: string[]): DateOrder {
  let dmy = false;
  let mdy = false;
  for (const raw of samples) {
    const m = /^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(ascii(raw).trim());
    if (!m) continue;
    if (+m[1] > 12) dmy = true;
    if (+m[2] > 12) mdy = true;
  }
  return mdy && !dmy ? "mdy" : "dmy";
}

/**
 * "৳1,250.50", "(500)", "-500 Tk", "Tk. 500", "Rs.500", "১২০০", "1,25,000", "1250,50" (decimal
 * comma) or "1.250,50" as a number; NaN when it is not an amount.
 */
export function toAmount(raw: string): number {
  // "500/-" and "500/=" are the usual way to write a whole-taka amount here, not a minus.
  let s = ascii(raw).trim().replace(/\/\s*[-=]$/, "").trim();
  if (!s) return NaN;
  const negative = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s) || /\bdr\b/i.test(s);
  // Currency words and their dot ("Tk.", "Rs.", "BDT") go first, so the dot isn't read as a decimal point.
  s = s.replace(/[a-z]+\.?/gi, " ").replace(/[^\d.,]/g, "");
  if (!/\d/.test(s)) return NaN;
  const dot = s.lastIndexOf(".");
  const comma = s.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) {
    // Both: whichever comes last is the decimal point ("1,250.50" or "1.250,50").
    s = dot > comma ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", ".");
  } else if (comma >= 0) {
    // One comma with one or two digits after it is a decimal comma ("1250,50"); otherwise commas group ("1,25,000").
    s = /^\d+,\d{1,2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if ((s.match(/\./g) ?? []).length > 1) {
    // Dots grouping thousands ("1.250.000").
    s = s.replace(/\./g, "");
  }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return NaN;
  const n = Number(s);
  return negative ? -n : n;
}

const INCOME = /^(income|in|credit|cr|deposit|received|receive|cash in|আয়|জমা)(?![a-z])/i;
const EXPENSE = /^(expense|out|debit|dr|withdrawal|paid|payment|send|cash out|ব্যয়|খরচ)(?![a-z])/i;
const SKIP = /^(transfer|move|ট্রান্সফার)(?![a-z])/i;

export interface BuildOptions {
  order: DateOrder;
  /** When nothing says which way the money went: an amount without a minus is an expense. */
  positiveIsExpense: boolean;
}

/** The entries in the file's rows (header row left out), and how many rows could not be read. */
export function buildRows(rows: string[][], map: Mapping, opts: BuildOptions): { rows: ImportRow[]; bad: number; skipped: number } {
  const out: ImportRow[] = [];
  let bad = 0;
  let skipped = 0;
  const at = (r: string[], f: Field) => (map[f] === undefined ? "" : (r[map[f]!] ?? "").trim());
  for (const r of rows) {
    const date = toDate(at(r, "date"), opts.order);
    let amount = NaN;
    let kind: ImportRow["kind"] | null = null;
    if (map.amount !== undefined) amount = toAmount(at(r, "amount"));
    if ((Number.isNaN(amount) || amount === 0) && (map.debit !== undefined || map.credit !== undefined)) {
      const debit = Math.abs(toAmount(at(r, "debit")) || 0);
      const credit = Math.abs(toAmount(at(r, "credit")) || 0);
      if (debit > 0) [amount, kind] = [debit, "expense"];
      else if (credit > 0) [amount, kind] = [credit, "income"];
    }
    const type = at(r, "type");
    if (type && SKIP.test(type)) {
      skipped++;
      continue;
    }
    if (!kind) {
      if (type && INCOME.test(type)) kind = "income";
      else if (type && EXPENSE.test(type)) kind = "expense";
      else if (amount < 0) kind = "expense";
      else kind = opts.positiveIsExpense ? "expense" : "income";
    }
    amount = Math.round(Math.abs(amount) * 100) / 100;
    if (!date || !Number.isFinite(amount) || amount < 0.005 || amount >= 1e9) {
      bad++;
      continue;
    }
    out.push({
      date,
      kind,
      amount,
      category: at(r, "category").slice(0, 60),
      sub: at(r, "sub").slice(0, 60),
      wallet: at(r, "wallet").slice(0, 40),
      note: at(r, "note").slice(0, 100),
    });
    if (out.length >= MAX_ROWS) break;
  }
  return { rows: out, bad, skipped };
}
