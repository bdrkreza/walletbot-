import { normalizePhone, phoneFromEmail } from "./phone";

/**
 * Personal app: when ALLOWED_EMAILS / ALLOWED_PHONE are set, only those accounts may use it.
 * Entries are emails (Google or password) or phone numbers (01XXXXXXXXX). Checked by the proxy
 * on every page and again by the endpoints that cost money (the AI ones), so a path the proxy
 * skips is no way round it.
 */
function allowedList(): string[] {
  return [process.env.ALLOWED_EMAILS, process.env.ALLOWED_PHONE]
    .filter(Boolean)
    .join(",")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean)
    .map((e) => normalizePhone(e) ?? e.toLowerCase());
}

/** Whether the account with this email (phone logins use 8801…@ addresses) may use the app. */
export function isAllowedAccount(email: string | null | undefined): boolean {
  const allowed = allowedList();
  if (allowed.length === 0) return true;
  const mail = (email ?? "").toLowerCase();
  return allowed.includes(phoneFromEmail(mail) ?? mail);
}
