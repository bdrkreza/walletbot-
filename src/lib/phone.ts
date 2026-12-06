// Phone-number login without SMS: the number is mapped to an internal email
// address and Supabase email+password auth is used underneath.

const PHONE_EMAIL_DOMAIN = "walletbot.app";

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

export function phoneToEmail(phone: string): string {
  return `${phone}@${PHONE_EMAIL_DOMAIN}`;
}

/** Inverse of phoneToEmail; null if the email is not a phone-login address. */
export function phoneFromEmail(email: string): string | null {
  const m = /^(8801\d{9})@walletbot\.app$/i.exec(email);
  return m ? m[1] : null;
}
