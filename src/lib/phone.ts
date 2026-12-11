// Phone-number login without SMS: the number is mapped to an internal email
// address and Supabase email+password auth is used underneath.
//
// The address must be on a domain no one else can receive mail for: Supabase's password-reset
// endpoint is public, and a reset mail sent to 8801…@<domain> would let whoever gets that domain's
// mail take the account over. Accounts used to be on walletbot.app, a domain this app doesn't own;
// they are moved by the migration 20261212120000, and logins still try the old address until then.

const PHONE_EMAIL_DOMAIN = "phone.bdwallet.vercel.app";
export const LEGACY_PHONE_EMAIL_DOMAIN = "walletbot.app";

/** Accepts 01XXXXXXXXX, +8801XXXXXXXXX, 8801XXXXXXXXX (Bangla digits ok). Returns 8801XXXXXXXXX or null. */
export function normalizePhone(input: string): string | null {
  const d = input
    .replace(/[০-৯]/g, (c) => String(c.charCodeAt(0) - 0x09e6))
    .replace(/[\s\-()]/g, "")
    .replace(/^\+/, "");
  if (/^01\d{9}$/.test(d)) return "880" + d.slice(1);
  if (/^8801\d{9}$/.test(d)) return d;
  return null;
}

export function phoneToEmail(phone: string, domain = PHONE_EMAIL_DOMAIN): string {
  return `${phone}@${domain}`;
}

/** Inverse of phoneToEmail; null if the email is not a phone-login address. */
export function phoneFromEmail(email: string): string | null {
  const m = /^(8801\d{9})@(?:phone\.bdwallet\.vercel\.app|walletbot\.app)$/i.exec(email);
  return m ? m[1] : null;
}
