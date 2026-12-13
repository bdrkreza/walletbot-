"use server";

import { revalidatePath } from "next/cache";
import { actionT } from "@/lib/i18n-action";
import { missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface NoteInput {
  /** Made on the phone when the note is started, so saving while typing never makes two. */
  id: string;
  title: string;
  body: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/;
const TITLE_MAX = 120;
const BODY_MAX = 5000;
const refresh = () => revalidatePath("/[lang]/notes", "page");

async function pending(t: Awaited<ReturnType<typeof actionT>>, error: { code?: string } | null) {
  if (missingTable(error)) return t("ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate.");
  return t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.");
}

/** Saves a note while it is typed: the first save makes it, later ones change it. */
export async function saveNote(input: NoteInput): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(input.id))) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const title = String(input.title ?? "").slice(0, TITLE_MAX);
  const body = String(input.body ?? "").slice(0, BODY_MAX);
  if (!title.trim() && !body.trim()) return { ok: false, message: t("নোট খালি।", "The note is empty.") };
  const supabase = await createClient();
  const { error } = await supabase
    .from("notes")
    .upsert({ id: input.id, title, body, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) return { ok: false, message: await pending(t, error) };
  refresh();
  return { ok: true, message: t("সেভ হয়েছে", "Saved") };
}

/** Remembers that the note was sent to the AI chat to become entries. */
export async function markNoteDone(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("notes").update({ done_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, message: await pending(t, error) };
  refresh();
  return { ok: true, message: "" };
}

export async function deleteNote(id: string, quiet = false): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("notes").delete().eq("id", id);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: quiet ? "" : t("নোট মুছে ফেলা হয়েছে", "Note deleted") };
}

/** "ফেরান" after deleting: puts the note back as it was, with its dates. */
export async function restoreNote(note: NoteInput & { doneAt: string | null; createdAt: string; updatedAt: string }): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(note.id))) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const date = (v: string | null) => (v && ISO.test(v) ? v : null);
  const supabase = await createClient();
  const { error } = await supabase.from("notes").upsert(
    {
      id: note.id,
      title: String(note.title ?? "").slice(0, TITLE_MAX),
      body: String(note.body ?? "").slice(0, BODY_MAX),
      done_at: date(note.doneAt),
      created_at: date(note.createdAt) ?? new Date().toISOString(),
      updated_at: date(note.updatedAt) ?? new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) return { ok: false, message: t("ফেরানো যায়নি। আবার চেষ্টা করুন।", "Couldn't undo. Please try again.") };
  refresh();
  return { ok: true, message: t("নোট ফিরিয়ে আনা হয়েছে", "Note restored") };
}
