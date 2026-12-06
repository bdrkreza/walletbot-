import type { User } from "@supabase/supabase-js";
import { phoneFromEmail } from "./phone";

/** The name the user gave (sign-up form, Google, or the account page), or "". */
export function userName(user: User | null): string {
  const meta = user?.user_metadata ?? {};
  return String(meta.full_name || meta.name || "").trim();
}

/** Phone number (as 01XXXXXXXXX) for phone logins, otherwise the email. */
export function userContact(user: User | null): string {
  const email = user?.email ?? "";
  const phone = phoneFromEmail(email);
  return phone ? `0${phone.slice(3)}` : email;
}

/** What to greet the user with: their name, else their phone number or email. */
export function displayName(user: User | null): string {
  return userName(user) || userContact(user).split("@")[0];
}
