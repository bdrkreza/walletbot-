"use server";

import { revalidatePath } from "next/cache";
import { budgetWarnings } from "@/lib/budget-alert";
import { getCatalog } from "@/lib/custom-categories";
import { bn, isDate, todayDhaka } from "@/lib/format";
import { actionLang, actionT } from "@/lib/i18n-action";
import { lowBalanceWarnings } from "@/lib/low-balance";
import { missingColumn, missingTable, writeTx } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { itemsFor, itemsLine, MAX_ITEMS, MAX_PEOPLE, ME, myDues, personKey, settle, splitProblem, type Person, type SplitItem } from "@/lib/split-bill";
import { isWallet } from "@/lib/wallets";
import type { ActionResult } from "../entry-actions";

export interface SplitInput {
  title: string;
  /** A note of the user's own: what was eaten, where. */
  note?: string;
  total: number;
  date: string;
  category: string;
  sub: string | null;
  /** The wallet the user's money came from (or the borrowed share is counted into). */
  wallet: string;
  /** Everyone in the bill: the user (`me`) and the others, each with their part and what they paid. */
  people: { name: string; share: number; paid: number; me?: boolean }[];
  /** An expense already written for the whole bill (split from Home): it becomes the user's part. */
  tx?: string | null;
  /** Split by item: the items (`who` by name, the user as ""), kept so the notes say who had what. */
  items?: { name: string; price: number; who: string[] }[];
  /** What was added or taken off the items: VAT and service as percents, tip and discount in taka. */
  extras?: { vat: number; service: number; tip: number; discount: number } | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cleanName = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
const refresh = () => revalidatePath("/[lang]", "layout");

/**
 * A bill shared among people, however it was paid. The user's part is their expense; of the
 * payments that even everyone out, those to the user are money owed to them (a "lent" due) and
 * those from the user money they owe (a "borrowed" due). Both count against the chosen wallet, so
 * it moves by what the user actually paid: their part out, what others owe them out, what they
 * owe in. Payments between two others are theirs and are only kept with the split.
 */
export async function splitBill(input: SplitInput): Promise<ActionResult> {
  const t = await actionT();
  const total = Math.round(Number(input.total) * 100) / 100;
  if (!Number.isFinite(total) || total < 0.01 || total >= 1e9) return { ok: false, message: t("মোট বিলের অঙ্ক দিন।", "Enter the bill total.") };
  if (!isDate(input.date)) return { ok: false, message: t("তারিখটি ঠিক নয়।", "Enter a valid date.") };
  // A bill already paid: not a day still to come.
  if (input.date > todayDhaka()) return { ok: false, message: t("আজকের পরের তারিখ দেওয়া যায় না।", "The date can't be after today.") };

  const list = Array.isArray(input.people) ? input.people : [];
  const meRows = list.filter((p) => p?.me === true);
  if (meRows.length !== 1) return { ok: false, message: t("ভাগটা ঠিক নয়। আবার চেষ্টা করুন।", "The split isn't right. Please try again.") };
  const others = list.filter((p) => p?.me !== true).map((p) => ({ name: cleanName(p.name), share: Number(p.share), paid: Number(p.paid) }));
  if (others.some((p) => !p.name || p.name === ME)) return { ok: false, message: t("প্রত্যেকের নাম দিন।", "Name everyone.") };
  if (others.length === 0) return { ok: false, message: t("অন্তত একজনের নাম দিন।", "Add at least one person.") };
  if (others.length > MAX_PEOPLE) return { ok: false, message: t("৩০ জনের বেশি নয়।", "At most 30 people.") };
  // "Rahim" and "rahim " are one person: two dues for them would be counted twice.
  const keys = others.map((p) => personKey(p.name));
  if (new Set(keys).size !== keys.length) return { ok: false, message: t("একই নাম দুবার দেওয়া হয়েছে।", "The same name is in twice.") };
  const people: Person[] = [{ key: ME, share: Number(meRows[0].share), paid: Number(meRows[0].paid) }, ...others.map((p) => ({ key: p.name, share: p.share, paid: p.paid }))];
  if (people.some((p) => !Number.isFinite(p.share) || !Number.isFinite(p.paid))) return { ok: false, message: t("প্রত্যেকের ভাগের অঙ্ক দিন।", "Enter each person's part.") };

  const problem = splitProblem(total, people);
  if (problem) {
    const why = {
      total: t("মোট বিলের অঙ্ক দিন।", "Enter the bill total."),
      people: t("অন্তত একজনের নাম দিন।", "Add at least one person."),
      negative: t("কারও ভাগ বা দেওয়া টাকা শূন্যের কম হতে পারে না।", "No part or payment can be below zero."),
      parts: t("ভাগগুলোর যোগফল মোট বিলের সমান হতে হবে।", "The parts must add up to the total."),
      paid: t("যারা দিয়েছেন তাদের টাকার যোগফল মোট বিলের সমান হতে হবে।", "What was paid must add up to the total."),
      nothing: t("এই বিলে আপনার ভাগও নেই, আপনি কিছু দেনওনি: আপনার হিসাবে লেখার কিছু নেই।", "You neither share in this bill nor paid any of it: nothing to write in your accounts."),
    }[problem];
    return { ok: false, message: why };
  }
  const me = people[0];
  const transfers = settle(people);
  const dues = myDues(transfers);
  const title = String(input.title ?? "").trim().slice(0, 60);
  const label = title || t("বিল", "Bill");
  const note = String(input.note ?? "").trim().replace(/\s+/g, " ").slice(0, 150);
  // By item: each one's things go in their note ("রেস্টুরেন্ট: ভাগ · বোরহানি, বিরিয়ানি (ভাগে)").
  const inParts = new Set(people.map((p) => personKey(p.key)));
  const items: SplitItem[] = (Array.isArray(input.items) ? input.items : []).slice(0, MAX_ITEMS).flatMap((it, i) => {
    const name = cleanName(it?.name);
    const price = Math.round(Number(it?.price) * 100) / 100;
    if (!name || !Number.isFinite(price) || price <= 0 || price >= 1e9) return [];
    const who = (Array.isArray(it.who) ? it.who : []).map((w) => (w === "" ? ME : cleanName(w))).filter((w) => inParts.has(personKey(w)));
    return [{ id: String(i), name, price, who }];
  });
  const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v) * 1e6) / 1e6 : 0);
  const extras = items.length && input.extras ? { vat: num(input.extras.vat), service: num(input.extras.service), tip: num(input.extras.tip), discount: num(input.extras.discount) } : null;
  // Those sharing: everyone named, and the user when they have a part.
  const sharing = people.filter((p) => p.key !== ME || p.share > 0).map((p) => p.key);
  const withItems = (start: string, key: string) => {
    const base = note ? `${start} · ${note}` : start;
    const line = items.length ? itemsLine(itemsFor(key, sharing, items), t("(ভাগে)", "(shared)"), 200 - base.length - 3) : "";
    return line ? `${base} · ${line}` : base;
  };
  const supabase = await createClient();

  // Split from Home: the expense written for the whole bill, which the user paid.
  let fromTx: { id: string; wallet: string } | null = null;
  if (input.tx) {
    if (!UUID.test(String(input.tx))) return { ok: false, message: t("খরচটি পাওয়া যায়নি।", "That expense wasn't found.") };
    const { data } = await supabase.from("transactions").select("id, kind, amount, wallet").eq("id", input.tx).maybeSingle();
    if (!data || data.kind !== "expense") return { ok: false, message: t("খরচটি পাওয়া যায়নি।", "That expense wasn't found.") };
    if (Math.round(Number(data.amount) * 100) !== Math.round(total * 100) || Math.round(me.paid * 100) !== Math.round(total * 100)) {
      return { ok: false, message: t("খরচের পুরো টাকা আপনি দিয়েছেন ধরে ভাগ করুন।", "Split it as paid in full by you, as the expense says.") };
    }
    fromTx = { id: data.id, wallet: String(data.wallet ?? "cash") };
  }
  const wallet = fromTx && isWallet(fromTx.wallet) ? fromTx.wallet : isWallet(input.wallet) ? input.wallet : "cash";

  const debtRows = (withWallet: boolean) =>
    dues.map((d) => ({
      person: d.name,
      direction: d.direction,
      amount: d.amount,
      note: (d.direction === "lent" ? withItems(t(`${label}: ভাগ`, `${label}: share`), d.name) : withItems(t(`${label}: আমার ভাগ`, `${label}: my share`), ME)).slice(0, 200),
      occurred_on: input.date,
      ...(withWallet ? { wallet } : {}),
    }));
  // Dues first: if they fail nothing is saved; if the expense then fails, they are taken back.
  let debts: { id: string }[] = [];
  if (dues.length) {
    let { data, error } = await supabase.from("debts").insert(debtRows(true)).select("id");
    // The debt wallet migration has not run yet: save the dues without it.
    if (missingColumn(error, "wallet")) ({ data, error } = await supabase.from("debts").insert(debtRows(false)).select("id"));
    if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
    debts = data ?? [];
  }
  const undo = async () => {
    if (debts.length) await supabase.from("debts").delete().in("id", debts.map((d) => d.id));
  };
  const failed = async () => {
    await undo();
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  };

  // The user's part as an expense: a new one, or the whole bill's expense made their part.
  let category: string | null = null;
  let txId: string | null = null;
  if (fromTx) {
    const { error } =
      me.share > 0
        ? await supabase.from("transactions").update({ amount: me.share }).eq("id", fromTx.id)
        : await supabase.from("transactions").delete().eq("id", fromTx.id);
    if (error) return failed();
    txId = me.share > 0 ? fromTx.id : null;
  } else if (me.share > 0) {
    const catalog = await getCatalog();
    category = catalog.names("expense").includes(input.category) ? input.category : "অন্যান্য";
    const { data: cat, error: catError } = await supabase
      .from("categories")
      .upsert({ name: category, kind: "expense", color: catalog.colorFor(category) }, { onConflict: "user_id,name" })
      .select("id")
      .single();
    if (catError) return failed();
    const { data: row, error } = await writeTx(
      {
        category_id: cat.id,
        kind: "expense",
        amount: me.share,
        note: withItems(t(`${label} (আমার ভাগ)`, `${label} (my share)`), ME).slice(0, 200),
        source: "text",
        occurred_on: input.date,
        wallet,
        subcategory: catalog.validSub(category, input.sub),
      },
      (v) => supabase.from("transactions").insert(v).select("id").single(),
    );
    if (error) return failed();
    txId = (row as { id: string } | null)?.id ?? null;
  }

  // Kept for the list of past splits; a split saved before its table was made is simply not listed.
  const nameOf = (k: string) => (k === ME ? "" : k);
  const kept = {
    title: title || null,
    total,
    occurred_on: input.date,
    people: people.map((p) => ({ name: nameOf(p.key), me: p.key === ME, share: p.share, paid: p.paid })),
    dues: dues.map((d, i) => ({ id: debts[i]?.id ?? null, name: d.name, direction: d.direction, amount: d.amount })),
    transfers: transfers.filter((x) => x.from !== ME && x.to !== ME).map((x) => ({ from: x.from, to: x.to, amount: x.amount })),
    tx: txId,
  };
  let { error: keptError } = await supabase.from("splits").insert({ ...kept, note: note || null, items: items.map((it) => ({ name: it.name, price: it.price, who: it.who.map(nameOf) })), extras });
  // A later migration has not run yet: the split is still listed, without what it adds.
  if (["note", "items", "extras"].some((c) => missingColumn(keptError, c))) ({ error: keptError } = await supabase.from("splits").insert(kept));
  if (keptError && !missingTable(keptError)) console.error("split not listed:", keptError.message);
  refresh();

  // The money that left the wallet: the same warnings as for any expense. Never undoes the split.
  const lang = await actionLang();
  const [budget, low] = await Promise.all([
    category ? budgetWarnings(supabase, [{ category, date: input.date }], lang).catch(() => []) : Promise.resolve([]),
    me.paid > 0 ? lowBalanceWarnings(supabase, [wallet], lang).catch(() => []) : Promise.resolve([]),
  ]);
  const warning = [budget[0], ...low].filter(Boolean).join(" · ") || undefined;

  const lent = dues.filter((d) => d.direction === "lent").length;
  const owe = dues.filter((d) => d.direction === "borrowed").length;
  const parts = [
    lent ? t(`${bn(lent)} জনের কাছে পাওনা`, `${lent} ${lent === 1 ? "person owes" : "people owe"} you`) : null,
    owe ? t(`${bn(owe)} জনকে দেনা`, `you owe ${owe}`) : null,
  ].filter(Boolean);
  return { ok: true, message: t(`বিল ভাগ হয়েছে${parts.length ? `: ${parts.join(", ")}` : ""}`, `Bill split${parts.length ? `: ${parts.join(", ")}` : ""}`), warning };
}

/** Deletes a split from the list of past splits; its dues and expense stay, as on their own screens. */
export async function forgetSplit(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("splits").delete().eq("id", id);
  if (error && !missingTable(error)) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("তালিকা থেকে সরানো হয়েছে", "Removed from the list") };
}

/** A group split with again and again: its name and its people. */
export async function saveSplitGroup(input: { id?: string; name: string; people: string[] }): Promise<ActionResult> {
  const t = await actionT();
  const name = cleanName(input.name).slice(0, 40);
  if (!name) return { ok: false, message: t("দলের একটা নাম দিন।", "Name the group.") };
  const seen = new Set<string>();
  const people = (Array.isArray(input.people) ? input.people : [])
    .map(cleanName)
    .filter((p) => p && p !== ME && !seen.has(personKey(p)) && seen.add(personKey(p)))
    .slice(0, MAX_PEOPLE);
  if (people.length === 0) return { ok: false, message: t("দলে অন্তত একজন রাখুন।", "Put at least one person in the group.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = input.id
    ? await supabase.from("split_groups").update({ name, people }).eq("id", input.id)
    : await supabase.from("split_groups").insert({ name, people });
  if (error) {
    if (missingTable(error)) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: t(`"${name}" দল রাখা হলো`, `Group "${name}" saved`) };
}

export async function deleteSplitGroup(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("split_groups").delete().eq("id", id);
  if (error && !missingTable(error)) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("দল মুছে ফেলা হয়েছে", "Group deleted") };
}

/** Where to send money (a bKash or Nagad number), put in the messages that ask for a share. */
export async function savePayNote(note: string): Promise<ActionResult> {
  const t = await actionT();
  const text = String(note ?? "").trim().replace(/\s+/g, " ").slice(0, 120) || null;
  const supabase = await createClient();
  const { error } = await supabase.from("user_settings").upsert({ pay_note: text, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) {
    if (missingTable(error) || missingColumn(error, "pay_note")) return { ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") };
    return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  }
  refresh();
  return { ok: true, message: text ? t("টাকা পাঠানোর নম্বর রাখা হলো", "Payment number saved") : t("নম্বর সরানো হয়েছে", "Number removed") };
}
