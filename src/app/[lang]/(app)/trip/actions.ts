"use server";

import { revalidatePath } from "next/cache";
import { rowId, sentBefore } from "@/lib/client-id";
import { isDate, todayDhaka } from "@/lib/format";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { cleanPeople, NAME_MAX, tripRows, tripSplit, tripTag } from "@/lib/trip";
import type { ActionResult } from "../entry-actions";

export interface TripInput {
  id?: string;
  name: string;
  start: string;
  budget?: number | null;
  people: { name: string; paid: number }[];
  /** For a new one kept offline: its id, made on the phone (lib/client-id). */
  clientId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const refresh = () => revalidatePath("/[lang]", "layout");
type T = (bn: string, en: string) => string;
const pending = (t: T): ActionResult => ({ ok: false, message: t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.") });
const failed = (t: T): ActionResult => ({ ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") });
/** The second trip on at once, refused by the table (trips_one_running). */
const another = (error: { message?: string } | null) => !!error?.message?.includes("trips_one_running");
const anotherMessage = (t: T): ActionResult => ({ ok: false, message: t("আরেকটা ট্রিপ চলছে। আগে সেটা শেষ করুন।", "Another trip is on. End it first.") });

/**
 * A trip started, or one changed: its name, first day, budget and the people with what they paid.
 * The tag is made from the name once, when it starts: the entries already carry it.
 */
export async function saveTrip(input: TripInput): Promise<ActionResult> {
  const t = await actionT();
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ").slice(0, NAME_MAX);
  if (!name) return { ok: false, message: t("ট্রিপের নাম দিন।", "Name the trip.") };
  if (input.id && !UUID.test(input.id)) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const today = todayDhaka();
  // A trip may be written down a little ahead, or after it began.
  if (!isDate(input.start) || input.start > addYear(today)) return { ok: false, message: t("শুরুর তারিখটা ঠিক নয়।", "Check the start date.") };
  const budget = input.budget == null || String(input.budget) === "" ? null : Math.round(Number(input.budget) * 100) / 100;
  if (budget !== null && (!Number.isFinite(budget) || budget <= 0 || budget >= 1e11)) return { ok: false, message: t("বাজেটটা ঠিক নয়।", "Check the budget.") };
  const people = cleanPeople(Array.isArray(input.people) ? input.people : []);
  const supabase = await createClient();
  const row = { name, start_on: input.start, budget, people };
  const { error } = input.id
    ? await supabase.from("trips").update(row).eq("id", input.id)
    : await supabase.from("trips").insert({ ...row, tag: tripTag(name), ...rowId(input.clientId) });
  if (another(error)) return anotherMessage(t);
  if (error && !sentBefore(error, input.clientId)) {
    if (missingTable(error)) return pending(t);
    // A first day moved after the last breaks the table's check.
    return failed(t);
  }
  refresh();
  return { ok: true, message: input.id ? t("আপডেট হয়েছে", "Updated") : t("ট্রিপ শুরু হলো: নতুন খরচ এই ট্রিপে যাবে", "Trip started: new expenses go on it") };
}

/** The trip ended on this day: new expenses no longer go on it. */
export async function endTrip(id: string, end: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  if (!isDate(end) || end > addYear(todayDhaka())) return { ok: false, message: t("তারিখটা ঠিক নয়।", "Check the date.") };
  const supabase = await createClient();
  const { error } = await supabase.from("trips").update({ end_on: end }).eq("id", id);
  if (error) return missingTable(error) ? pending(t) : { ok: false, message: t("শেষের দিন শুরুর আগে হতে পারে না।", "It can't end before it began.") };
  refresh();
  return { ok: true, message: t("ট্রিপ শেষ হলো", "Trip ended") };
}

/** An ended trip on again (ended by mistake): only while no other is on. */
export async function reopenTrip(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("trips").update({ end_on: null }).eq("id", id);
  if (another(error)) return anotherMessage(t);
  if (error) return missingTable(error) ? pending(t) : failed(t);
  refresh();
  return { ok: true, message: t("ট্রিপ আবার চালু হলো", "Trip is on again") };
}

/** The trip deleted; its entries stay, with their tag. */
export async function deleteTrip(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("trips").delete().eq("id", id);
  if (error && !missingTable(error)) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: t("ট্রিপ মুছে ফেলা হয়েছে; খরচগুলো আছে", "Trip deleted; its expenses stay") };
}

/**
 * An ended trip's payments that are the user's, written as dues: lent to each who owes the user,
 * borrowed from each the user owes. No wallet moves: the money already left as the trip's
 * expenses (or was paid by the others), and it comes back into a wallet when a due is settled.
 * Worked out here again from the saved entries, and written once.
 */
export async function writeTripDues(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(id))) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  const supabase = await createClient();
  const { data: trip, error } = await supabase.from("trips").select("id, name, tag, start_on, end_on, people, dues_on").eq("id", id).maybeSingle();
  if (error) return missingTable(error) ? pending(t) : failed(t);
  if (!trip) return { ok: false, message: t("পাওয়া যায়নি।", "Not found.") };
  if (!trip.end_on) return { ok: false, message: t("আগে ট্রিপটা শেষ করুন।", "End the trip first.") };
  if (trip.dues_on) return { ok: false, message: t("ভাগগুলো আগেই দেনা-পাওনায় তোলা হয়েছে।", "The shares are in dues already.") };

  const span = { tag: trip.tag as string, start: trip.start_on as string, end: trip.end_on as string };
  const { data: rows, error: rowsError } = await supabase
    .from("transactions")
    .select("kind, amount, note, occurred_on")
    .eq("kind", "expense")
    .gte("occurred_on", span.start)
    .lte("occurred_on", span.end)
    .ilike("note", `%#${span.tag}%`)
    .limit(5000);
  if (rowsError) return failed(t);
  const mine = tripRows((rows ?? []).map((r) => ({ ...r, amount: Number(r.amount) })), span).reduce((s, r) => s + r.amount, 0);
  const split = tripSplit(mine, cleanPeople((trip.people as { name: string; paid: number }[]) ?? []));
  if (split.dues.length === 0) return { ok: false, message: t("কারও সাথে আপনার লেনদেন বাকি নেই।", "Nobody owes you, and you owe nobody.") };

  // Marked first, only if not marked already: two taps (or two phones) write the dues once.
  const today = todayDhaka();
  const { data: marked } = await supabase.from("trips").update({ dues_on: today }).eq("id", id).is("dues_on", null).select("id");
  if (!marked?.length) return { ok: false, message: t("ভাগগুলো আগেই দেনা-পাওনায় তোলা হয়েছে।", "The shares are in dues already.") };
  const name = String(trip.name);
  const { error: debtError } = await supabase.from("debts").insert(
    split.dues.map((d) => ({
      person: d.person,
      direction: d.direction,
      amount: d.amount,
      note: t(`${name}: ট্রিপের ভাগ`, `${name}: trip share`).slice(0, 100),
      occurred_on: span.end,
    })),
  );
  if (debtError) {
    await supabase.from("trips").update({ dues_on: null }).eq("id", id);
    return failed(t);
  }
  refresh();
  return { ok: true, message: t("ভাগগুলো দেনা-পাওনায় তোলা হলো", "The shares are in dues") };
}

function addYear(day: string): string {
  return `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`;
}
