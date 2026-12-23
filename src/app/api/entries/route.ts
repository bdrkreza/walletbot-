import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cleanShop } from "@/lib/shops";
import { budgetWarnings } from "@/lib/budget-alert";
import { getCatalog } from "@/lib/custom-categories";
import { actionLang } from "@/lib/i18n-action";
import { lowBalanceWarnings } from "@/lib/low-balance";
import { ENTRY_TYPES } from "@/lib/entry-types";
import type { ParsedEntry } from "@/lib/parse";
import { planPaybacks } from "@/lib/paybacks";
import { priceNote } from "@/lib/prices";
import { tFor } from "@/lib/i18n";
import { setDebtSettled, settleDebtPart, type SettledStep } from "@/app/[lang]/(app)/entry-actions";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FALLBACK_CATEGORIES } from "@/lib/categories";
import { isDate } from "@/lib/format";
import { getOpenDebts, missingColumn, OPTIONAL_COLS } from "@/lib/queries";
import { isWallet } from "@/lib/wallets";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function valid(e: ParsedEntry) {
  return (
    ENTRY_TYPES.includes(e.type) &&
    typeof e.amount === "number" &&
    e.amount >= 0.005 &&
    e.amount < 1e9 &&
    typeof e.category === "string" &&
    isDate(e.date)
  );
}

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Inserts rows in one statement (all or none), leaving out optional columns an old database lacks. */
async function insertAll(supabase: SupabaseClient, table: "transactions" | "debts", rows: Record<string, unknown>[]) {
  let current = rows;
  for (;;) {
    const res = await supabase.from(table).insert(current).select("id");
    const optional = table === "transactions" ? OPTIONAL_COLS : ["wallet"];
    const missing = optional.find((c) => c in (current[0] ?? {}) && missingColumn(res.error, c));
    if (!missing) return res;
    current = current.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== missing)));
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  // Checked on this server (the project signs with an ES256 key): no trip to the auth server.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const entries: ParsedEntry[] = Array.isArray(body?.entries) ? body.entries : [];
  const source: "text" | "voice" = body?.source === "voice" ? "voice" : "text";
  const rawText = clip(body?.rawText, 1000) || null;

  if (entries.length === 0 || entries.length > 20 || !entries.every(valid)) {
    return NextResponse.json({ error: "invalid_entries" }, { status: 400 });
  }

  // The chat card is claimed first: a second save of the same card (a double tap, a retry after a
  // lost answer) finds it saved already and adds nothing.
  const messageId = typeof body?.messageId === "string" && UUID.test(body.messageId) ? body.messageId : null;
  let claimedFrom: string | null = null;
  if (messageId) {
    const { data: card } = await supabase.from("chat_messages").select("status").eq("id", messageId).eq("kind", "entries").maybeSingle();
    if (card?.status === "saved") return NextResponse.json({ saved: 0, alreadySaved: true, ids: { transactions: [], debts: [] }, warnings: [] });
    if (card) {
      const { data: claimed } = await supabase
        .from("chat_messages")
        .update({ status: "saved" })
        .eq("id", messageId)
        .neq("status", "saved")
        .select("id");
      if (!claimed?.length) return NextResponse.json({ saved: 0, alreadySaved: true, ids: { transactions: [], debts: [] }, warnings: [] });
      claimedFrom = String(card.status);
    }
  }
  const unclaim = () =>
    claimedFrom ? supabase.from("chat_messages").update({ status: claimedFrom }).eq("id", messageId!) : Promise.resolve();
  const fail = async () => {
    await unclaim();
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  };

  const lang = await actionLang();
  const t = tFor(lang);

  // Money paid back settles dues that are there: which ones, worked out before anything is saved,
  // so a card naming nobody with an open due (or more than is open) says so and saves nothing.
  const paybacks = entries.filter((e) => e.type === "debt_back" || e.type === "debt_repaid");
  let steps: Exclude<ReturnType<typeof planPaybacks>, { error: string }>["steps"] = [];
  if (paybacks.length) {
    let open;
    try {
      open = await getOpenDebts(supabase);
    } catch {
      return fail();
    }
    const plan = planPaybacks(open, paybacks, t);
    if ("error" in plan) {
      await unclaim();
      return NextResponse.json({ error: "payback", message: plan.error }, { status: 422 });
    }
    steps = plan.steps;
  }

  const catalog = await getCatalog();
  // Only the app's categories of the right kind: anything else falls back to "অন্যান্য" (or
  // "অন্যান্য আয়" for income), so an AI answer can never turn a category into the other kind.
  const categoryOf = (e: ParsedEntry) => {
    const kind = e.type === "income" ? "income" : "expense";
    const name = clip(e.category, 60);
    return catalog.names(kind).includes(name) ? name : FALLBACK_CATEGORIES[kind === "income" ? 1 : 0];
  };

  const debtRows = entries
    .filter((e) => e.type === "debt_lent" || e.type === "debt_borrowed")
    .map((e) => ({
      person: clip(e.person, 60) || "অজানা",
      direction: e.type === "debt_lent" ? "lent" : "borrowed",
      amount: e.amount,
      note: clip(e.note, 100),
      occurred_on: e.date,
      // The wallet the loan left (lent) or came into (borrowed); none for a due only written down.
      wallet: isWallet(e.wallet) ? e.wallet : null,
    }));

  const txEntries = entries.filter((e) => e.type === "expense" || e.type === "income");
  const catIds = new Map<string, string>();
  for (const name of new Set(txEntries.map(categoryOf))) {
    const kind = txEntries.find((e) => categoryOf(e) === name)!.type;
    const { data: cat, error } = await supabase
      .from("categories")
      .upsert({ name, kind, color: catalog.colorFor(name) }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (error) return fail();
    catIds.set(name, cat.id as string);
  }
  const txRows = txEntries.map((e) => {
    const category = categoryOf(e);
    return {
      category_id: catIds.get(category),
      kind: e.type,
      amount: e.amount,
      note: clip(e.note, 100) || category,
      source,
      raw_text: rawText,
      occurred_on: e.date,
      wallet: isWallet(e.wallet) ? e.wallet : "cash",
      subcategory: catalog.validSub(category, e.subcategory),
      // Where it was bought, when the message or the receipt said (lib/shops).
      shop: e.type === "expense" ? cleanShop(e.shop) || null : null,
    };
  });

  // Each table in one statement; if the second fails, the first is taken back, so a card is
  // saved whole or not at all and a retry never doubles part of it.
  const saved = { transactions: [] as string[], debts: [] as string[], settled: [] as SettledStep[] };
  if (debtRows.length) {
    const { data, error } = await insertAll(supabase, "debts", debtRows);
    if (error || !data) return fail();
    saved.debts = data.map((r) => r.id as string);
  }
  if (txRows.length) {
    const { data, error } = await insertAll(supabase, "transactions", txRows);
    if (error || !data) {
      if (saved.debts.length) await supabase.from("debts").delete().in("id", saved.debts);
      return fail();
    }
    saved.transactions = data.map((r) => r.id as string);
    // One thing bought by weight or count: noted for the price book (lib/prices.ts), checked again
    // here. The entry is saved either way; a note that fails (the migration not run yet) is only logged.
    const notes = txEntries.flatMap((e, i) => {
      const p = e.type === "expense" ? priceNote(e.item, e.qty, e.unit) : null;
      return p && saved.transactions[i] ? [{ transaction_id: saved.transactions[i], ...p }] : [];
    });
    if (notes.length) {
      const { error: noteError } = await supabase.from("price_notes").insert(notes);
      if (noteError) console.error("price notes not saved", noteError.message);
    }
  }

  // Then the dues money came back on (or was paid back on), as the dues screen settles them.
  let unsettled = 0;
  for (const step of steps) {
    const res = await (step.whole ? setDebtSettled(step.id, true, step.wallet) : settleDebtPart(step.id, step.paid, step.wallet)).catch(() => null);
    if (!res?.ok) unsettled++;
    // Kept so "ফেরান" on the voice screen can open them again (undoSaved).
    else saved.settled.push(res.restId ? { id: step.id, rest: res.restId } : { id: step.id });
  }

  const expenses = entries.filter((e) => e.type === "expense").map((e) => ({ category: categoryOf(e), date: e.date }));
  // Wallets money left: expenses (cash when none was said) and loans given from a wallet.
  const spentFrom = [
    ...new Set([
      ...entries.filter((e) => e.type === "expense").map((e) => (isWallet(e.wallet) ? e.wallet : "cash")),
      ...entries.filter((e) => (e.type === "debt_lent" || e.type === "debt_repaid") && isWallet(e.wallet)).map((e) => e.wallet as string),
    ]),
  ];
  const [budget, low] = await Promise.all([
    expenses.length ? budgetWarnings(supabase, expenses, lang).catch(() => []) : [],
    lowBalanceWarnings(supabase, spentFrom, lang).catch(() => []),
  ]);
  const warnings = [
    ...budget,
    ...low,
    ...(unsettled ? [t("কিছু ধার মেটানো যায়নি: ধারের পাতায় দেখে নিন।", "Some dues couldn't be settled: check them on the dues screen.")] : []),
  ];

  return NextResponse.json({ saved: entries.length, ids: saved, warnings });
}
