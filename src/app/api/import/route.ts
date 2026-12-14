import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { nameIn, type Catalog } from "@/lib/categories";
import { MAX_ROWS, type ImportRow } from "@/lib/csv-import";
import { getCatalog } from "@/lib/custom-categories";
import { isDate } from "@/lib/format";
import { getTransactionsBetween, writeTx } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { WALLETS, type WalletId, isWallet } from "@/lib/wallets";

const CHUNK = 500;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The app's category for a name from another app: by Bangla or English name, or by a type's name. */
function categoryFor(raw: string, rawSub: string, kind: "expense" | "income", catalog: Catalog): { category: string; sub: string | null } {
  const names = catalog.names(kind);
  const fallback = kind === "income" ? "অন্যান্য আয়" : "অন্যান্য";
  const want = norm(raw);
  const wantSub = norm(rawSub);
  const subIn = (category: string, w: string) =>
    w ? (catalog.subsOf(category).find((s) => norm(s.name) === w || norm(s.id) === w || s.en.toLowerCase().split(" ").includes(w))?.id ?? null) : null;
  if (want) {
    const hit = names.find((n) => norm(n) === want || norm(nameIn(n, "en")) === want || norm(nameIn(n, "bn")) === want);
    if (hit) return { category: hit, sub: subIn(hit, wantSub) };
    // "Rickshaw" as the category: one of the types.
    for (const n of names) {
      const sub = subIn(n, want);
      if (sub) return { category: n, sub };
    }
  }
  return { category: names.includes(fallback) ? fallback : names[0], sub: null };
}

function walletFor(raw: string, fallback: WalletId): WalletId {
  const w = norm(raw);
  if (!w) return fallback;
  if (isWallet(w)) return w;
  const hit = WALLETS.find((x) => norm(x.label) === w || norm(x.labelEn) === w);
  if (hit) return hit.id;
  if (/bkash|বিকাশ/.test(w)) return "bkash";
  // "নগদ অ্যাপ": this app's name for Nagad until December 2026, in older exports.
  if (/nagad|নগদ অ্যাপ/.test(w)) return "nagad";
  if (/bank|card|ব্যাংক|কার্ড/.test(w)) return "bank";
  if (/cash|ক্যাশ|হাতে/.test(w)) return "cash";
  return fallback;
}

const isRow = (r: unknown): r is ImportRow => {
  const x = r as ImportRow;
  return (
    !!x &&
    isDate(x.date) &&
    (x.kind === "expense" || x.kind === "income") &&
    typeof x.amount === "number" &&
    Number.isFinite(x.amount) &&
    x.amount >= 0.005 &&
    x.amount < 1e9 &&
    ["category", "sub", "wallet", "note"].every((k) => typeof x[k as keyof ImportRow] === "string")
  );
};

/**
 * Adds entries read from a CSV file (lib/csv-import). Rows already in the account (same date, type,
 * amount and note) are skipped, so importing the same file twice adds nothing the second time.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const list: unknown[] = Array.isArray(body?.rows) ? body.rows : [];
  if (list.length === 0 || list.length > MAX_ROWS) return NextResponse.json({ error: "bad_rows" }, { status: 400 });
  const rows = list.filter(isRow);
  if (rows.length === 0) return NextResponse.json({ error: "bad_rows" }, { status: 400 });
  const defaultWallet: WalletId = isWallet(body?.wallet) ? body.wallet : "cash";

  const catalog = await getCatalog();
  const entries = rows.map((r) => {
    const { category, sub } = categoryFor(r.category, r.sub, r.kind, catalog);
    const note = r.note.trim().slice(0, 100) || category;
    return { ...r, category, sub, note, wallet: walletFor(r.wallet, defaultWallet) };
  });

  // What the account already has in these dates, counted per key: a key seen twice there skips two rows.
  const from = entries.reduce((m, e) => (e.date < m ? e.date : m), entries[0].date);
  const to = entries.reduce((m, e) => (e.date > m ? e.date : m), entries[0].date);
  const key = (date: string, kind: string, amount: number, note: string) => `${date}|${kind}|${amount.toFixed(2)}|${norm(note)}`;
  const have = new Map<string, number>();
  for (const r of await getTransactionsBetween(supabase, from, addDays(to, 1))) {
    if (r.kind !== "expense" && r.kind !== "income") continue;
    const k = key(r.occurred_on, r.kind, r.amount, r.note ?? "");
    have.set(k, (have.get(k) ?? 0) + 1);
  }
  const fresh = entries.filter((e) => {
    const k = key(e.date, e.kind, e.amount, e.note);
    const n = have.get(k) ?? 0;
    if (n > 0) {
      have.set(k, n - 1);
      return false;
    }
    return true;
  });

  // Each category used, made once.
  const catIds = new Map<string, string>();
  for (const e of fresh) {
    if (catIds.has(e.category)) continue;
    const { data: cat, error } = await supabase
      .from("categories")
      .upsert({ name: e.category, kind: e.kind, color: catalog.colorFor(e.category) }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (error) return NextResponse.json({ error: "failed" }, { status: 500 });
    catIds.set(e.category, cat.id);
  }

  let added = 0;
  for (let i = 0; i < fresh.length; i += CHUNK) {
    const chunk = fresh.slice(i, i + CHUNK).map((e) => ({
      category_id: catIds.get(e.category),
      kind: e.kind,
      amount: e.amount,
      note: e.note,
      source: "text",
      occurred_on: e.date,
      wallet: e.wallet,
      subcategory: e.sub,
    }));
    // writeTx drops the wallet/subcategory columns on an old database; it takes one row or many.
    const { error } = await writeTx(chunk[0], (first) =>
      supabase.from("transactions").insert(chunk.map((c) => Object.fromEntries(Object.keys(first).map((k) => [k, c[k as keyof typeof c]])))),
    );
    if (error) {
      console.error("import failed", error.message);
      if (added) revalidatePath("/[lang]", "layout");
      return NextResponse.json({ error: "partial", added, duplicates: entries.length - fresh.length }, { status: 500 });
    }
    added += chunk.length;
  }
  if (added) revalidatePath("/[lang]", "layout");
  return NextResponse.json({ added, duplicates: entries.length - fresh.length });
}
