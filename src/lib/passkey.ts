import type { T } from "./i18n";

/** True when this browser can use passkeys (WebAuthn). */
export function passkeySupported(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function";
}

/**
 * What to tell the user about a failed passkey sign-in or registration, or null when there is
 * nothing to say (they closed the fingerprint prompt themselves).
 */
export function passkeyError(error: unknown, t: T): string | null {
  const e = error as { code?: string; name?: string; cause?: { name?: string } } | null;
  const code = e?.code;
  if (code === "ERROR_CEREMONY_ABORTED" || e?.name === "NotAllowedError" || e?.cause?.name === "NotAllowedError") return null;
  if (code === "passkey_disabled") {
    return t("পাসকি এখনো চালু করা হয়নি (Supabase সেটিং)।", "Passkeys aren't turned on yet (Supabase setting).");
  }
  if (code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") {
    return t("এই ফোনের পাসকি আগেই যোগ করা আছে।", "This phone's passkey is already added.");
  }
  if (code === "webauthn_challenge_expired") return t("সময় শেষ হয়ে গেছে, আবার চেষ্টা করুন।", "That took too long, please try again.");
  if (code === "ERROR_INVALID_DOMAIN" || code === "ERROR_INVALID_RP_ID") {
    return t("এই ঠিকানা থেকে পাসকি চলে না (Supabase-এর পাসকি সেটিং দেখুন)।", "Passkeys don't work from this address (check the Supabase passkey setting).");
  }
  return t("পাসকি দিয়ে হলো না। আবার চেষ্টা করুন।", "That didn't work with your passkey. Please try again.");
}
