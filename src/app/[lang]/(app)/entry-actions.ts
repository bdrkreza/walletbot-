"use server";

import { revalidatePath } from "next/cache";
import { cleanShop } from "@/lib/shops";
import { createClient } from "@/lib/supabase/server";
import { getCatalog } from "@/lib/custom-categories";
import { budgetWarnings } from "@/lib/budget-alert";
import { lowBalanceWarnings } from "@/lib/low-balance";
import { actionLang, actionT } from "@/lib/i18n-action";
import type { T } from "@/lib/i18n";
import { getOpenDebts, missingColumn, writeTx } from "@/lib/queries";
import { planOffset } from "@/lib/paybacks";
import { isWallet } from "@/lib/wallets";
import { bn, money } from "@/lib/format";
import { nameIn } from "@/lib/categories";
import { conflictWith } from "@/lib/offline-conflict";
import { priceNote } from "@/lib/prices";

export interface ActionResult {
  ok: boolean;
  message: string;
  /** After an expense: a budget now 80% used or more, or a wallet under its low-balance amount. */
  warning?: string;
  /** For settling a due: whether a wallet's balance moved. */
  moved?: boolean;
  /** For settling part of a due: the new due holding what is still open. */
  restId?: string;
  /**
   * Not saved for a passing reason (the database didn't answer): the same entry may well save on
   * another try. An entry kept offline then stays to be sent again (components/OfflineSync), where
   * one refused for what it holds (a deleted category, say) is given back to be written again.
   */
  retry?: boolean;
  /**
   * A change made without a connection, refused because the entry was changed or deleted
   * elsewhere after it (see EntryInput.base): the other change stands, and the message says so.
   */
  conflict?: boolean;
}

export interface EntryInput {
  /** Set to edit an existing transaction. */
  id?: string;
  mode: "expense" | "income" | "due";
  amount: number;
  date: string;
  note: string;
  category?: string;
  /** Type id within the category; anything the category does not have is dropped. */
  sub?: string | null;
  wallet?: string;
  person?: string;
  direction?: "lent" | "borrowed";
  /** For a due: when it is to be paid back (YYYY-MM-DD), or empty. */
  dueOn?: string;
  /**
   * For a new entry: an id made on the phone, used as the new row's id. Sending the same entry
   * again (a retry after a lost answer, two tabs sending the offline queue) then saves it once.
   */
  clientId?: string;
  /**
   * For an edit sent later (made without a connection): when the entry had last changed as the
   * phone saw it (`updated_at`). The edit is made only if it still has, so a change made since
   * on another phone is never undone by an older one arriving after it.
   */
  base?: string;
  /**
   * A new expense that is one thing bought with a quantity (from the shopping list): noted for the
   * price book (lib/prices), against the entry's id, so only with `clientId`.
   */
  item?: string;
  qty?: number;
  unit?: string;
  /**
   * For an expense: the shop or place it was bought at (/shops). Left out of an edit, the entry
   * keeps the one it has (a screen that doesn't know it never clears it); empty clears it.
   */
  shop?: string | null;
}

/** A `base` time as sent by a phone, or null for anything else. */
const baseTime = (v: unknown) => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : null);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const failed = (t: T): ActionResult => ({ ok: false, retry: true, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") });

const validDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/** Every page shows money, so refresh them all. */
const refreshAll = () => revalidatePath("/[lang]", "layout");

/** The new row's id from the phone, when it sent a valid one. */
const newId = (clientId: unknown) => (typeof clientId === "string" && UUID.test(clientId) ? { id: clientId } : {});
/** The row is already there: the same entry was sent before. */
const alreadySaved = (error: { code?: string } | null) => error?.code === "23505";

/** Adds or edits a transaction, or adds a debt, from the "নতুন হিসাব" sheet. */
export async function saveEntry(input: EntryInput): Promise<ActionResult> {
  const t = await actionT();
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 0.005 || amount >= 1e9) {
    return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  }
  if (!validDate(input.date)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  const note = String(input.note ?? "").trim().slice(0, 100);
  const supabase = await createClient();

  if (input.mode === "due") {
    const direction = input.direction === "borrowed" ? "borrowed" : "lent";
    const person = String(input.person ?? "").trim().slice(0, 60);
    if (!person) return { ok: false, message: t("ব্যক্তির নাম দিন।", "Enter the person's name.") };
    const dueOn = input.dueOn && validDate(input.dueOn) ? input.dueOn : null;
    const debt: Record<string, unknown> = {
      person,
      direction,
      amount,
      // A note the user did not write is stored in the language they use the app in.
      note: note || (direction === "lent" ? t("ধার দেওয়া হয়েছে", "Lent") : t("ধার নেওয়া হয়েছে", "Borrowed")),
      occurred_on: input.date,
    };
    Object.assign(debt, newId(input.clientId));
    // The wallet the money left or came into; "none" (or nothing) for a due that never touched one.
    const wallet = isWallet(input.wallet) ? input.wallet : null;
    if (dueOn) debt.due_on = dueOn;
    if (wallet) debt.wallet = wallet;
    let { error } = await supabase.from("debts").insert(debt);
    // A later column's migration has not run yet: save the due without it, whichever is named first.
    for (;;) {
      const missing = ["due_on", "wallet"].find((col) => col in debt && missingColumn(error, col));
      if (!missing) break;
      delete debt[missing];
      ({ error } = await supabase.from("debts").insert(debt));
    }
    if (alreadySaved(error)) return { ok: true, message: t("বাকি/পাওনার হিসাব যুক্ত হয়েছে", "Due added") };
    if (error) return failed(t);
    refreshAll();
    // Money lent out of a wallet can take it under its low-balance amount.
    const warning =
      wallet && direction === "lent"
        ? (await lowBalanceWarnings(supabase, [wallet], await actionLang()).catch(() => [])).join(" · ") || undefined
        : undefined;
    return { ok: true, message: t("বাকি/পাওনার হিসাব যুক্ত হয়েছে", "Due added"), warning };
  }

  const kind = input.mode === "income" ? "income" : "expense";
  const catalog = await getCatalog();
  const category = String(input.category ?? "");
  if (!catalog.names(kind).includes(category)) return { ok: false, message: t("খাত নির্বাচন করুন।", "Choose a category.") };
  const wallet = isWallet(input.wallet) ? input.wallet : "cash";

  const { data: cat, error: catError } = await supabase
    .from("categories")
    .upsert({ name: category, kind, color: catalog.colorFor(category) }, { onConflict: "user_id,name" })
    .select("id")
    .single();
  if (catError) return failed(t);

  const warn = async () => {
    if (kind !== "expense") return undefined;
    const lang = await actionLang();
    const [budget, low] = await Promise.all([
      budgetWarnings(supabase, [{ category, date: input.date }], lang).catch(() => []),
      lowBalanceWarnings(supabase, [wallet], lang).catch(() => []),
    ]);
    return [budget[0], ...low].filter(Boolean).join(" · ") || undefined;
  };

  const row = {
    category_id: cat.id,
    kind,
    amount,
    note: note || category,
    occurred_on: input.date,
    wallet,
    subcategory: catalog.validSub(category, input.sub),
    // An income has no shop; an expense's is set when the phone sent one (lib/shops).
    ...(kind === "income" ? { shop: null } : input.shop !== undefined ? { shop: cleanShop(input.shop) || null } : {}),
  };

  if (input.id) {
    if (!UUID.test(input.id)) return { ok: false, message: t("এন্ট্রিটি পাওয়া যায়নি।", "Entry not found.") };
    const base = baseTime(input.base);
    // RLS limits the update to the signed-in user's own rows. An edit made offline goes through
    // only if the row is as the phone saw it.
    const { data: changed, error } = await writeTx(row, (v) => {
      const q = supabase.from("transactions").update(v).eq("id", input.id!);
      return (base ? q.eq("updated_at", base) : q).select("id");
    });
    if (error) return failed(t);
    if (base && !changed?.length) return conflictWith(supabase, input.id, t);
    refreshAll();
    return { ok: true, message: t("লেনদেন আপডেট হয়েছে", "Transaction updated"), warning: await warn() };
  }

  const { error } = await writeTx({ ...row, ...newId(input.clientId), source: "text" }, (v) => supabase.from("transactions").insert(v));
  if (error && !alreadySaved(error)) return failed(t);
  // One thing bought with a quantity: noted for the price book. The entry stands either way.
  const bought = kind === "expense" && newId(input.clientId).id ? priceNote(input.item, input.qty, input.unit) : null;
  if (bought) {
    const { error: noteError } = await supabase.from("price_notes").upsert({ transaction_id: input.clientId, ...bought }, { onConflict: "transaction_id", ignoreDuplicates: true });
    if (noteError) console.error("price note not saved", noteError.message);
  }
  if (error) return { ok: true, message: t("নতুন হিসাব সংরক্ষিত হয়েছে", "Entry saved") };
  refreshAll();
  return { ok: true, message: t("নতুন হিসাব সংরক্ষিত হয়েছে", "Entry saved"), warning: await warn() };
}

/**
 * Deletes an entry. `base`, for a delete made without a connection: when the entry had last
 * changed as the phone saw it; it is deleted only if it still has (changed on another phone
 * since, it stays, and the message says why). Already gone counts as done.
 */
export async function deleteTx(id: string, base?: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("এন্ট্রিটি পাওয়া যায়নি।", "Entry not found.") };
  const supabase = await createClient();
  const seen = baseTime(base);
  const q = supabase.from("transactions").delete().eq("id", id);
  const { data, error } = await (seen ? q.eq("updated_at", seen) : q).select("id");
  if (error) return { ok: false, retry: true, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  if (seen && !data?.length) {
    const res = await conflictWith(supabase, id, t);
    // Deleted elsewhere already: what was asked for is done.
    if (!res.conflict) return { ok: true, message: t("হিসাব মুছে ফেলা হয়েছে", "Deleted") };
    return res;
  }
  refreshAll();
  return { ok: true, message: t("হিসাব মুছে ফেলা হয়েছে", "Deleted") };
}

/** The most entries one "select many" action takes: far more than a screen shows, and one statement still. */
const MANY_MAX = 200;
/** The ids picked on the phone, each once, only what can be an id. */
const pickedIds = (ids: unknown) => [...new Set(Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string" && UUID.test(x)) : [])].slice(0, MANY_MAX);

/** Deletes the entries picked together on the home screen, in one statement: all of them or none. */
export async function deleteEntries(ids: string[]): Promise<ActionResult> {
  const t = await actionT();
  const lang = await actionLang();
  const list = pickedIds(ids);
  if (!list.length) return { ok: false, message: t("কোনো হিসাব বাছাই করা হয়নি।", "No entries selected.") };
  const supabase = await createClient();
  // RLS limits the delete to the signed-in user's own rows.
  const { data, error } = await supabase.from("transactions").delete().in("id", list).select("id");
  if (error) return { ok: false, retry: true, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  const n = data?.length ?? 0;
  // Gone already (deleted from another phone, say): nothing to say was done.
  if (!n) return { ok: false, message: t("হিসাবগুলো পাওয়া যায়নি।", "Entries not found.") };
  refreshAll();
  return { ok: true, message: t(`${bn(n, lang)}টি হিসাব মুছে ফেলা হয়েছে`, `${n} ${n === 1 ? "entry" : "entries"} deleted`) };
}

/**
 * Moves the entries picked together to another category (and its type, if one was chosen). Only
 * entries of the category's own kind move: an income entry never lands in an expense category,
 * whatever the phone sent. An entry whose note was just its old category's name (written by the
 * app when the user left the note empty) takes the new one's, so its title doesn't name the old.
 */
export async function moveEntries(ids: string[], category: string, sub?: string | null): Promise<ActionResult> {
  const t = await actionT();
  const lang = await actionLang();
  const list = pickedIds(ids);
  if (!list.length) return { ok: false, message: t("কোনো হিসাব বাছাই করা হয়নি।", "No entries selected.") };
  const catalog = await getCatalog();
  const name = String(category ?? "");
  const kind = (["expense", "income"] as const).find((k) => catalog.names(k).includes(name));
  if (!kind) return { ok: false, message: t("খাত নির্বাচন করুন।", "Choose a category.") };
  const supabase = await createClient();

  const { data: cat, error: catError } = await supabase
    .from("categories")
    .upsert({ name, kind, color: catalog.colorFor(name) }, { onConflict: "user_id,name" })
    .select("id")
    .single();
  if (catError) return failed(t);

  const { data: rows, error: readError } = await supabase.from("transactions").select("id, note, category:categories(name)").in("id", list).eq("kind", kind);
  if (readError) return failed(t);
  const found = (rows ?? []) as unknown as { id: string; note: string | null; category: { name: string } | null }[];
  if (!found.length) return { ok: false, message: t("এই খাতে নেওয়ার মতো হিসাব নেই।", "None of these entries can go in this category.") };

  const named = found.filter((r) => !r.note || r.note === r.category?.name).map((r) => r.id);
  const rest = found.filter((r) => !named.includes(r.id)).map((r) => r.id);
  const values = { category_id: cat.id, subcategory: catalog.validSub(name, sub) };
  for (const [group, extra] of [
    [named, { note: name }],
    [rest, {}],
  ] as const) {
    if (!group.length) continue;
    const { error } = await writeTx({ ...values, ...extra }, (v) => supabase.from("transactions").update(v).in("id", group).eq("kind", kind));
    if (error) return failed(t);
  }
  refreshAll();
  const n = found.length;
  const shown = nameIn(name, lang);
  return { ok: true, message: t(`${bn(n, lang)}টি হিসাব “${shown}” খাতে নেওয়া হয়েছে`, `${n} ${n === 1 ? "entry" : "entries"} moved to “${shown}”`) };
}

/** A due money paid back settled (app/api/entries): `rest` is the due cut off for what was still open. */
export interface SettledStep {
  id: string;
  rest?: string;
}

/**
 * Undo of a just-saved voice/chat entry: removes the rows it created and opens again the dues
 * money paid back had settled ("সালমান ৫০০ ফেরত দিল", then "ফেরান"), a due paid in part
 * joined back into one. Only while those dues are as the payback left them.
 */
export async function undoSaved(ids: { transactions: string[]; debts: string[]; settled?: SettledStep[] }): Promise<ActionResult> {
  const t = await actionT();
  const tx = (ids?.transactions ?? []).filter((x) => UUID.test(x));
  const debts = (ids?.debts ?? []).filter((x) => UUID.test(x));
  const settled = (Array.isArray(ids?.settled) ? ids.settled : []).filter((s) => UUID.test(s?.id) && (s.rest === undefined || UUID.test(s.rest)));
  const supabase = await createClient();
  for (const step of settled) {
    // A due already open again (a second tap after one that half failed) is fine as it is.
    const res = step.rest ? await joinPart(supabase, step.id, step.rest) : (await setDebtSettled(step.id, false)).ok || (await isOpen(supabase, step.id));
    if (!res) return { ok: false, message: t("ফেরানো যায়নি। আবার চেষ্টা করুন।", "Couldn't undo. Please try again.") };
  }
  const results = await Promise.all([
    tx.length ? supabase.from("transactions").delete().in("id", tx) : null,
    debts.length ? supabase.from("debts").delete().in("id", debts) : null,
  ]);
  if (results.some((r) => r?.error)) return { ok: false, message: t("ফেরানো যায়নি। আবার চেষ্টা করুন।", "Couldn't undo. Please try again.") };
  refreshAll();
  return { ok: true, message: t("এন্ট্রি বাতিল করা হয়েছে", "Entry undone") };
}

const isOpen = async (supabase: Awaited<ReturnType<typeof createClient>>, id: string) =>
  (await supabase.from("debts").select("settled").eq("id", id).maybeSingle()).data?.settled === false;

/**
 * Takes back paying part of a due: the settled piece gets its whole amount again and opens, and
 * the piece cut off for the rest goes. Only if the rest is still open and the piece still settled,
 * so a due changed since is left alone. True when done (or nothing was left to do).
 */
async function joinPart(supabase: Awaited<ReturnType<typeof createClient>>, id: string, restId: string): Promise<boolean> {
  const [{ data: paid }, { data: rest }] = await Promise.all([
    supabase.from("debts").select("*").eq("id", id).maybeSingle(),
    supabase.from("debts").select("*").eq("id", restId).maybeSingle(),
  ]);
  if (!paid || !rest || !paid.settled || rest.settled) return !!paid && !paid.settled;
  const values: Record<string, unknown> = { amount: Math.round((Number(paid.amount) + Number(rest.amount)) * 100) / 100, settled: false };
  if ("settled_wallet" in paid) Object.assign(values, { settled_wallet: null, settled_at: null });
  const { data: done, error } = await supabase.from("debts").update(values).eq("id", id).eq("settled", true).select("id");
  if (error || !done?.length) return false;
  const { error: gone } = await supabase.from("debts").delete().eq("id", restId).eq("settled", false);
  return !gone;
}

/**
 * Marks a due settled or open again. When settling, `wallet` is where the money came back into
 * (lent) or was paid from (borrowed), so that wallet's balance moves; null leaves balances alone.
 * Reopening takes that movement back.
 */
export async function setDebtSettled(id: string, settled: boolean, wallet: string | null = null): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Due not found.") };
  const supabase = await createClient();
  const values = settled
    ? { settled, settled_wallet: isWallet(wallet) ? wallet : null, settled_at: new Date().toISOString() }
    : { settled, settled_wallet: null, settled_at: null };
  // Only an open due is settled (and only a settled one reopened), so a double tap moves money once.
  const update = (v: Record<string, unknown>) => supabase.from("debts").update(v).eq("id", id).eq("settled", !settled).select("id, direction");
  let moved = !!values.settled_wallet;
  let { data, error } = await update(values);
  // The wallet columns' migration has not run yet: just flip the mark.
  if (missingColumn(error, "settled_")) {
    moved = false;
    ({ data, error } = await update({ settled }));
  }
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  // Nothing changed: it was already settled (or reopened), say from another tab.
  if (!data?.length) {
    return { ok: false, message: settled ? t("হিসাবটি আগেই পরিশোধিত হয়েছে।", "This due is already settled.") : t("হিসাবটি আগেই চালু আছে।", "This due is already open.") };
  }
  refreshAll();
  // Paying back a loan from a wallet can take it under its low-balance amount.
  const warning =
    moved && data[0].direction === "borrowed"
      ? (await lowBalanceWarnings(supabase, [values.settled_wallet as string], await actionLang()).catch(() => [])).join(" · ") || undefined
      : undefined;
  return {
    ok: true,
    moved,
    warning,
    message: settled ? t("হিসাব পরিশোধিত হয়েছে", "Marked as settled") : t("হিসাব আবার চালু হয়েছে", "Marked as open again"),
  };
}

/**
 * Part of a due came back (or was paid): 100 of 150 today, the rest later. The due is cut in two:
 * this one becomes the part paid and is settled into `wallet` as setDebtSettled does, and a new
 * open due holds what is left, with the same person, note, day and wallet, and `restDueOn` as its
 * pay-back date when one is given. The new row keeps the old one's created_at, so the two together
 * count in the wallet exactly as the one did (wallet_totals looks at when a due was written).
 * The whole amount, or more, settles the due as it is.
 */
export async function settleDebtPart(id: string, paid: number, wallet: string | null = null, restDueOn: string | null = null): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Due not found.") };
  const part = Number(paid);
  if (!Number.isFinite(part) || part < 0.005) return { ok: false, message: t("টাকার অঙ্কটি ঠিক নয়।", "Enter a valid amount.") };
  const supabase = await createClient();
  // RLS limits this to the signed-in user's own rows.
  const { data: debt, error: readError } = await supabase.from("debts").select("*").eq("id", id).maybeSingle();
  if (readError) return failed(t);
  if (!debt) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Due not found.") };
  if (debt.settled) return { ok: false, message: t("হিসাবটি আগেই পরিশোধিত হয়েছে।", "This due is already settled.") };
  const cents = (n: number) => Math.round(n * 100);
  const total = Number(debt.amount);
  if (cents(part) >= cents(total)) return setDebtSettled(id, true, wallet);
  const rest = (cents(total) - cents(part)) / 100;

  // What is left first: if that fails nothing has changed. Only columns this database has (the
  // row read above shows which), so it saves before the later migrations too.
  const left: Record<string, unknown> = { person: debt.person, direction: debt.direction, amount: rest, note: debt.note, occurred_on: debt.occurred_on };
  if (debt.created_at) left.created_at = debt.created_at;
  if (debt.wallet) left.wallet = debt.wallet;
  const dueOn = restDueOn && validDate(restDueOn) ? restDueOn : (debt.due_on ?? null);
  if (dueOn && "due_on" in debt) left.due_on = dueOn;
  // Both pieces carry the id of the due they were first cut from, so a bill paid back in three
  // goes stays one bill (where the column is there yet).
  const bill = "part_of" in debt ? ((debt.part_of as string | null) ?? id) : null;
  if (bill) left.part_of = bill;
  const { data: made, error: leftError } = await supabase.from("debts").insert(left).select("id").single();
  if (leftError || !made) return failed(t);

  // Then the part paid. Only a due still open and still the amount read above, so two taps (or
  // two phones) cut it once; if this changes nothing, what was just made is taken back.
  const settledWallet = isWallet(wallet) && "settled_wallet" in debt ? wallet : null;
  const values: Record<string, unknown> = { amount: part, settled: true };
  if (bill) values.part_of = bill;
  if ("settled_wallet" in debt) Object.assign(values, { settled_wallet: settledWallet, settled_at: new Date().toISOString() });
  const { data: done, error } = await supabase.from("debts").update(values).eq("id", id).eq("settled", false).eq("amount", debt.amount).select("id");
  if (error || !done?.length) {
    await supabase.from("debts").delete().eq("id", made.id);
    return error ? failed(t) : { ok: false, message: t("হিসাবটি এর মধ্যে বদলে গেছে। আবার চেষ্টা করুন।", "This due changed meanwhile. Please try again.") };
  }
  refreshAll();
  // Paying part of a loan back from a wallet can take it under its low-balance amount.
  const warning =
    settledWallet && debt.direction === "borrowed"
      ? (await lowBalanceWarnings(supabase, [settledWallet], await actionLang()).catch(() => [])).join(" · ") || undefined
      : undefined;
  return { ok: true, moved: !!settledWallet, restId: made.id as string, warning, message: t("আংশিক পরিশোধ জমা হয়েছে", "Part payment saved") };
}

/** What a change made offline makes of a saved due; every field optional (left as it is). */
export interface DebtSet {
  settled?: boolean;
  /** With `settled: true`: where the money came back into or was paid from; null for none. */
  settled_wallet?: string | null;
  direction?: "lent" | "borrowed";
  person?: string;
  amount?: number;
  note?: string;
  occurred_on?: string;
  due_on?: string | null;
  wallet?: string | null;
}

/**
 * A change to a saved due made offline (lib/offline-queue), sent once back online: `set` makes it
 * so (settled, reopened, edited, or several at once), null deletes it. Made only if the due is
 * still as the phone saw it (`base`, its updated_at): changed elsewhere meanwhile, the newer
 * change stands and the message says why; already deleted counts as done for a delete.
 */
export async function changeDebt(id: string, set: DebtSet | null, base: string): Promise<ActionResult> {
  const t = await actionT();
  // "fresh": a due made on this phone, changed before it was first saved (it waits ahead of this
  // change in the same list, so it is saved first). Nobody else could have seen it meanwhile: there
  // is no time to check.
  const fresh = base === "fresh";
  const seen = fresh ? null : baseTime(base);
  if (!UUID.test(id) || (!seen && !fresh)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Due not found.") };
  const asSeen = <Q extends { eq: (column: string, value: string) => Q }>(q: Q) => (seen ? q.eq("updated_at", seen) : q);
  const supabase = await createClient();
  if (!set) {
    const { data, error } = await asSeen(supabase.from("debts").delete().eq("id", id)).select("id");
    if (error) return { ok: false, retry: true, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
    if (!data?.length) {
      const res = await conflictWith(supabase, id, t, "debts");
      if (!res.conflict) return { ok: true, message: t("হিসাব মুছে ফেলা হয়েছে", "Deleted") };
      return res;
    }
    refreshAll();
    return { ok: true, message: t("হিসাব মুছে ফেলা হয়েছে", "Deleted") };
  }

  // Each field checked again here: nothing from the phone is taken as it came.
  const bad = { ok: false, message: t("হিসাবটির তথ্য ঠিক নয়।", "This due's details aren't valid.") } as const;
  const values: Record<string, unknown> = {};
  if (set.direction !== undefined) {
    if (set.direction !== "lent" && set.direction !== "borrowed") return bad;
    values.direction = set.direction;
  }
  if (set.person !== undefined) {
    const person = String(set.person).trim().slice(0, 60);
    if (!person) return bad;
    values.person = person;
  }
  if (set.amount !== undefined) {
    const amount = Number(set.amount);
    if (!Number.isFinite(amount) || amount < 0.005 || amount >= 1e9) return bad;
    values.amount = Math.round(amount * 100) / 100;
  }
  if (set.note !== undefined) values.note = String(set.note).trim().slice(0, 100);
  if (set.occurred_on !== undefined) {
    if (!validDate(String(set.occurred_on))) return bad;
    values.occurred_on = set.occurred_on;
  }
  if (set.due_on !== undefined) {
    if (set.due_on !== null && !validDate(String(set.due_on))) return bad;
    values.due_on = set.due_on;
  }
  if (set.wallet !== undefined) values.wallet = isWallet(set.wallet) ? set.wallet : null;
  if (set.settled !== undefined) {
    values.settled = !!set.settled;
    Object.assign(
      values,
      set.settled ? { settled_wallet: isWallet(set.settled_wallet) ? set.settled_wallet : null, settled_at: new Date().toISOString() } : { settled_wallet: null, settled_at: null },
    );
  }
  if (!Object.keys(values).length) return { ok: true, message: t("হিসাব আপডেট হয়েছে", "Due updated") };

  const { data, error } = await asSeen(supabase.from("debts").update(values).eq("id", id)).select("id");
  if (error) return failed(t);
  if (!data?.length) return conflictWith(supabase, id, t, "debts");
  refreshAll();
  return { ok: true, message: t("হিসাব আপডেট হয়েছে", "Due updated") };
}

export async function deleteDebtById(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Due not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("debts").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refreshAll();
  return { ok: true, message: t("হিসাব মুছে ফেলা হয়েছে", "Deleted") };
}

/**
 * Someone owes me and I owe them too (200 to them, 100 to me): the two are set against each other,
 * as people square up, without money changing hands. As much as the smaller side is settled on
 * both sides, oldest first, part of the last one where it runs out (the rest stays open, as when a
 * due is paid in part); no wallet moves. The person as the dues screen groups them: the same name,
 * whatever its case or spacing.
 */
export async function offsetDues(person: string): Promise<ActionResult> {
  const t = await actionT();
  const plain = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const name = typeof person === "string" ? person.trim().slice(0, 60) : "";
  if (!name) return { ok: false, message: t("হিসাবটি পাওয়া যায়নি।", "Due not found.") };
  const supabase = await createClient();
  let open;
  try {
    open = (await getOpenDebts(supabase)).filter((d) => plain(d.person) === plain(name)).map((d) => ({ ...d, person: name }));
  } catch {
    return failed(t);
  }
  const plan = planOffset(open, name, t);
  if ("error" in plan) return { ok: false, message: plan.error };
  const { amount, left } = plan;
  let failedSteps = 0;
  for (const step of plan.steps) {
    const res = await (step.whole ? setDebtSettled(step.id, true, null) : settleDebtPart(step.id, step.paid, null)).catch(() => null);
    if (!res?.ok) failedSteps++;
  }
  refreshAll();
  if (failedSteps) return { ok: false, message: t("কাটাকাটি পুরোটা হয়নি: হিসাবগুলো দেখে নিন।", "The set-off didn't go through in full: check the dues.") };
  return {
    ok: true,
    message:
      left === 0
        ? t(`${name}-এর সাথে ${money(amount)} কাটাকাটি হলো: শোধবোধ`, `Set off ${money(amount)} with ${name}: you're even`)
        : left > 0
          ? t(`${name}-এর সাথে ${money(amount)} কাটাকাটি হলো: এখন পাবেন ${money(left)}`, `Set off ${money(amount)} with ${name}: they now owe you ${money(left)}`)
          : t(`${name}-এর সাথে ${money(amount)} কাটাকাটি হলো: এখন দেবেন ${money(-left)}`, `Set off ${money(amount)} with ${name}: you now owe ${money(-left)}`),
  };
}
