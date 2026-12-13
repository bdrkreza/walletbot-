"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { actionT } from "@/lib/i18n-action";
import { missingColumn, missingTable } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "../entry-actions";

export interface NoteInput {
  /** Made on the phone when the note is started, so saving while typing never makes two. */
  id: string;
  title: string;
  body: string;
  /** Folder name, "" for none. */
  folder: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:?\d{2})$/;
const TITLE_MAX = 120;
const BODY_MAX = 5000;
const FOLDER_MAX = 40;
/** Days a deleted note waits in "সম্প্রতি মোছা". */
const KEEP_DELETED_DAYS = 30;
const refresh = () => revalidatePath("/[lang]/notes", "page");
const folderName = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, FOLDER_MAX);
const PENDING = ["ডাটাবেস আপডেট বাকি: npm run db:migrate চালান।", "Database update pending: run npm run db:migrate."] as const;
/** Columns added by the folders migration; code works without them until it has run. */
const LATER = ["folder", "deleted_at"];
const laterMissing = (error: { code?: string; message?: string } | null) => LATER.some((c) => missingColumn(error, c));
/** Colours a folder can be given (see FOLDER_COLORS in NotesClient). */
const COLORS = ["sky", "teal", "green", "yellow", "orange", "pink", "violet", "slate"];

/** Saves a row; before the folders migration has run, without its folder and deleted date. */
async function upsert(supabase: SupabaseClient, row: Record<string, unknown>) {
  const { error } = await supabase.from("notes").upsert(row, { onConflict: "id" });
  if (error && laterMissing(error)) {
    const rest = { ...row };
    for (const c of LATER) delete rest[c];
    return (await supabase.from("notes").upsert(rest, { onConflict: "id" })).error;
  }
  return error;
}

/** Saves a note while it is typed: the first save makes it, later ones change it. */
export async function saveNote(input: NoteInput): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(input.id))) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const title = String(input.title ?? "").slice(0, TITLE_MAX);
  const body = String(input.body ?? "").slice(0, BODY_MAX);
  if (!title.trim() && !body.trim()) return { ok: false, message: t("নোট খালি।", "The note is empty.") };
  const supabase = await createClient();
  const error = await upsert(supabase, { id: input.id, title, body, folder: folderName(input.folder), updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: missingTable(error) ? t(...PENDING) : t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  refresh();
  return { ok: true, message: t("সেভ হয়েছে", "Saved") };
}

/** Remembers that the note was sent to the AI chat to become entries. */
export async function markNoteDone(id: string): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("notes").update({ done_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  refresh();
  return { ok: true, message: "" };
}

/**
 * Moves a note to "সম্প্রতি মোছা" (gone for good after 30 days). An emptied note, and every note
 * before the migration has run, is deleted outright.
 */
export async function deleteNote(id: string, quiet = false): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(id)) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const supabase = await createClient();
  let error = null;
  let trashed = false;
  if (!quiet) {
    ({ error } = await supabase.from("notes").update({ deleted_at: new Date().toISOString() }).eq("id", id));
    trashed = !error;
    // Notes deleted long ago leave for good.
    if (trashed) await supabase.from("notes").delete().lt("deleted_at", new Date(Date.now() - KEEP_DELETED_DAYS * 86_400_000).toISOString());
  }
  if (quiet || (error && laterMissing(error))) ({ error } = await supabase.from("notes").delete().eq("id", id));
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  if (quiet) return { ok: true, message: "" };
  return { ok: true, message: trashed ? t("নোট \"সম্প্রতি মোছা\"-তে গেছে", "Note moved to Recently deleted") : t("নোট মুছে ফেলা হয়েছে", "Note deleted") };
}

/** Brings a note back: from "সম্প্রতি মোছা", or (with "ফেরান") as it was, with its dates and folder. */
export async function restoreNote(note: NoteInput & { doneAt: string | null; createdAt: string; updatedAt: string }): Promise<ActionResult> {
  const t = await actionT();
  if (!UUID.test(String(note.id))) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const date = (v: string | null) => (v && ISO.test(v) ? v : null);
  const supabase = await createClient();
  const error = await upsert(supabase, {
    id: note.id,
    title: String(note.title ?? "").slice(0, TITLE_MAX),
    body: String(note.body ?? "").slice(0, BODY_MAX),
    folder: folderName(note.folder),
    done_at: date(note.doneAt),
    deleted_at: null,
    created_at: date(note.createdAt) ?? new Date().toISOString(),
    updated_at: date(note.updatedAt) ?? new Date().toISOString(),
  });
  if (error) return { ok: false, message: t("ফেরানো যায়নি। আবার চেষ্টা করুন।", "Couldn't undo. Please try again.") };
  refresh();
  return { ok: true, message: t("নোট ফিরিয়ে আনা হয়েছে", "Note restored") };
}

/** Deletes a note from "সম্প্রতি মোছা" for good; with no id, all of them. */
export async function deleteForever(id?: string): Promise<ActionResult> {
  const t = await actionT();
  if (id !== undefined && !UUID.test(id)) return { ok: false, message: t("নোটটি পাওয়া যায়নি।", "Note not found.") };
  const supabase = await createClient();
  const q = supabase.from("notes").delete().not("deleted_at", "is", null);
  const { error } = id ? await q.eq("id", id) : await q;
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  refresh();
  return { ok: true, message: id ? t("নোট চিরতরে মুছে গেছে", "Note deleted for good") : t("সব মোছা নোট চিরতরে মুছে গেছে", "All deleted notes are gone for good") };
}

/** Renames a folder: every note in it moves to the new name (joining that folder if it exists). */
export async function renameFolder(from: string, to: string): Promise<ActionResult> {
  const t = await actionT();
  const old = folderName(from);
  const name = folderName(to);
  if (!old) return { ok: false, message: t("ফোল্ডারটি পাওয়া যায়নি।", "Folder not found.") };
  if (!name) return { ok: false, message: t("ফোল্ডারের নাম দিন।", "Name the folder.") };
  const supabase = await createClient();
  const { error } = await supabase.from("notes").update({ folder: name }).eq("folder", old);
  if (error) return { ok: false, message: laterMissing(error) ? t(...PENDING) : t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  // Its colour goes with it, unless the folder it joins already has one. Before the colours
  // migration has run there is nothing to move.
  if (old !== name) {
    const { data: target } = await supabase.from("note_folder_colors").select("name").eq("name", name).maybeSingle();
    if (target) await supabase.from("note_folder_colors").delete().eq("name", old);
    else await supabase.from("note_folder_colors").update({ name, updated_at: new Date().toISOString() }).eq("name", old);
  }
  refresh();
  return { ok: true, message: t("ফোল্ডারের নাম বদলেছে", "Folder renamed") };
}

/** Removes a folder; its notes stay, outside any folder. */
export async function removeFolder(name: string): Promise<ActionResult> {
  const t = await actionT();
  const old = folderName(name);
  if (!old) return { ok: false, message: t("ফোল্ডারটি পাওয়া যায়নি।", "Folder not found.") };
  const supabase = await createClient();
  const { error } = await supabase.from("notes").update({ folder: "" }).eq("folder", old);
  if (error) return { ok: false, message: t("মোছা যায়নি। আবার চেষ্টা করুন।", "Couldn't delete. Please try again.") };
  await supabase.from("note_folder_colors").delete().eq("name", old);
  refresh();
  return { ok: true, message: t("ফোল্ডার মুছেছে, নোটগুলো আছে", "Folder removed; its notes are kept") };
}

/** Gives a folder one of the set colours, on every phone signed in to this account. */
export async function setFolderColor(name: string, color: string): Promise<ActionResult> {
  const t = await actionT();
  const folder = folderName(name);
  if (!folder) return { ok: false, message: t("ফোল্ডারটি পাওয়া যায়নি।", "Folder not found.") };
  if (!COLORS.includes(color)) return { ok: false, message: t("এই রঙ নেই।", "That colour isn't available.") };
  const supabase = await createClient();
  const { error } = await supabase
    .from("note_folder_colors")
    .upsert({ name: folder, color, updated_at: new Date().toISOString() }, { onConflict: "user_id,name" });
  if (error) return { ok: false, message: missingTable(error) ? t(...PENDING) : t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  refresh();
  return { ok: true, message: t("ফোল্ডারের রঙ বদলেছে", "Folder colour changed") };
}
