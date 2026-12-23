import { parseAmountInput } from "./budget";
import { nameIn, type Catalog } from "./categories";
import { catOf } from "./category-stats";
import type { Lang } from "./i18n";
import type { TransferRow, TxRow } from "./queries";
import { tagQuery, tagsIn } from "./tags";
import { isWallet, walletLabel, walletMeta, type WalletId } from "./wallets";

/** Whether a transaction matches search text: its note, category, type, wallet or shop, in Bangla or English. */
export function matchesQuery(r: TxRow, query: string, catalog: Catalog, lang: Lang): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  // "#ঈদ" finds that tag only, not #ঈদবাজার.
  const tag = tagQuery(q);
  if (tag) return tagsIn(r.note).includes(tag);
  const cat = catOf(r);
  const w = walletMeta(r.wallet);
  const texts = [r.note ?? "", cat, nameIn(cat, "bn"), catalog.subName(cat, r.sub) ?? "", w.label, r.shop ?? ""];
  if (lang === "en") texts.push(nameIn(cat, "en"), catalog.subName(cat, r.sub, "en") ?? "", walletLabel(w, "en"));
  // Amounts too: "500" finds every ৳500 entry.
  const digits = q.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  if (/^\d+$/.test(digits) && String(r.amount) === digits) return true;
  return texts.some((x) => x.toLowerCase().includes(q));
}

export interface TxFilters {
  q: string;
  kind: "all" | "expense" | "income" | "transfer";
  wallet: WalletId | "all";
  /** Category name, or "" for all. */
  cat: string;
  min: number | null;
  max: number | null;
}

/** Reads filters from a search page address (or the export link built from it). */
export function filtersFrom(get: (key: string) => string | null): TxFilters {
  const kind = get("kind");
  const wallet = get("wallet");
  const amount = (key: string) => {
    const n = parseAmountInput(get(key) ?? "");
    return n === null || Number.isNaN(n) ? null : n;
  };
  return {
    q: (get("q") ?? "").trim(),
    kind: kind === "expense" || kind === "income" || kind === "transfer" ? kind : "all",
    wallet: isWallet(wallet) ? wallet : "all",
    cat: get("cat") ?? "",
    min: amount("min"),
    max: amount("max"),
  };
}

const inAmount = (n: number, f: TxFilters) => (f.min === null || n >= f.min) && (f.max === null || n <= f.max);

export function filterTx(rows: TxRow[], f: TxFilters, catalog: Catalog, lang: Lang): TxRow[] {
  if (f.kind === "transfer") return [];
  return rows.filter(
    (r) =>
      (f.kind === "all" || r.kind === f.kind) &&
      (f.wallet === "all" || r.wallet === f.wallet) &&
      (!f.cat || catOf(r) === f.cat) &&
      inAmount(r.amount, f) &&
      matchesQuery(r, f.q, catalog, lang),
  );
}

export function filterTransfers(list: TransferRow[], f: TxFilters): TransferRow[] {
  if ((f.kind !== "all" && f.kind !== "transfer") || f.cat) return [];
  const q = f.q.trim().toLowerCase();
  const tag = tagQuery(q);
  return list.filter(
    (x) =>
      (f.wallet === "all" || x.from === f.wallet || x.to === f.wallet) &&
      inAmount(x.amount, f) &&
      (!q || (tag ? tagsIn(x.note).includes(tag) : (x.note ?? "").toLowerCase().includes(q))),
  );
}
