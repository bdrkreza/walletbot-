"use server";

import { actionT } from "@/lib/i18n-action";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isDeleteWord } from "@/lib/delete-account";

/** Every receipt photo the account kept (receipts/<user id>/...), so none is left behind. */
async function removeReceipts(admin: NonNullable<ReturnType<typeof createAdminClient>>, uid: string) {
  const bucket = admin.storage.from("receipts");
  // A page at a time: each removal shortens the list, so the first page is read again until empty.
  for (let round = 0; round < 50; round++) {
    const { data, error } = await bucket.list(uid, { limit: 1000 });
    if (error) throw error;
    if (!data?.length) return;
    const { error: gone } = await bucket.remove(data.map((f) => `${uid}/${f.name}`));
    if (gone) throw gone;
  }
}

/**
 * The tables whose deletes note the row for the phone's copy (note_deleted_row, into deleted_rows).
 * Left to the user's cascade, that note would point at a user being deleted and refuse, undoing the
 * whole delete; emptied first, while the user is still there, the notes are taken by the cascade.
 * Entries before categories and transfers before entries, as they point that way. (The migration
 * 20261226180000 makes the trigger skip a gone user, so this is only needed until it has run.)
 */
const NOTED = ["transfers", "transactions", "debts", "recurring", "goals", "installments", "event_budgets", "assets", "categories"];

async function emptyNoted(admin: NonNullable<ReturnType<typeof createAdminClient>>, uid: string) {
  for (const table of NOTED) {
    const { error } = await admin.from(table).delete().eq("user_id", uid);
    // A table whose migration hasn't run has nothing to delete.
    if (error && error.code !== "42P01" && error.code !== "PGRST205") throw error;
  }
}

/**
 * Deletes the signed-in account for good (Account → অ্যাকাউন্ট মুছে ফেলুন). The user is checked
 * from the session, never taken from the client, and must have typed the word that confirms it.
 * Receipt photos go first (storage keeps no tie to the account); deleting the user then takes every
 * row of every table with it (each refers to auth.users "on delete cascade"), the shared ledgers it
 * owns included, for their members too. The session cookies go last.
 */
export async function deleteMyAccount(word: string): Promise<{ ok: boolean; message: string }> {
  const t = await actionT();
  if (!isDeleteWord(word)) return { ok: false, message: t("নিশ্চিত করতে ঠিক লেখাটা লিখুন।", "Type the word exactly to confirm.") };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return { ok: false, message: t("আবার লগইন করে চেষ্টা করুন।", "Log in again and try.") };
  const admin = createAdminClient();
  const failed = { ok: false, message: t("এখন মোছা গেল না। একটু পরে আবার চেষ্টা করুন।", "Couldn't delete it now. Please try again in a while.") };
  if (!admin) return failed;
  try {
    await removeReceipts(admin, uid);
    await emptyNoted(admin, uid);
  } catch (e) {
    console.error("delete account: clearing rows failed", e);
    return failed;
  }
  const { error } = await admin.auth.admin.deleteUser(uid);
  if (error) {
    console.error("delete account: deleting the user failed", error.code, error.message);
    return failed;
  }
  // The account is gone; this only clears this browser's session cookies.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  return { ok: true, message: t("অ্যাকাউন্ট মুছে ফেলা হয়েছে", "Your account was deleted") };
}
