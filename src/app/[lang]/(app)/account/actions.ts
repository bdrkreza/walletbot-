"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { isLang, LANG_COOKIE } from "@/lib/i18n";
import { actionT } from "@/lib/i18n-action";
import { createClient } from "@/lib/supabase/server";

/** Sets the name shown in the header and the chat greeting. */
export async function updateName(name: string): Promise<{ ok: boolean; message: string }> {
  const t = await actionT();
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) return { ok: false, message: t("নাম দিন।", "Enter a name.") };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ data: { full_name: clean } });
  if (error) return { ok: false, message: t("সেভ হয়নি। আবার চেষ্টা করুন।", "Couldn't save. Please try again.") };
  // The header reads the name from the session token, so get one that carries the new name.
  await supabase.auth.refreshSession();
  revalidatePath("/[lang]", "layout");
  return { ok: true, message: t("নাম সেভ হয়েছে", "Name saved") };
}

/** Remembers the app's language for a year; the proxy serves every page in it. */
export async function setLanguage(lang: string): Promise<void> {
  if (!isLang(lang)) return;
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
